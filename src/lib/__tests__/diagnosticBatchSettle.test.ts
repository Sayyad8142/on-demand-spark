import { beforeEach, describe, expect, it } from "vitest";
import {
  clearDiagnostics, diagnosticHeartbeatBatch, DIAGNOSTICS_SERVER_SYNC_ENABLED,
  pendingDiagnostics, recordDiagnostic, settleHeartbeatBatch,
} from "../diagnosticsSync";

const NOW = Date.parse("2026-12-16T12:00:00Z");

describe("diagnostic heartbeat batch settlement", () => {
  beforeEach(() => { localStorage.clear(); clearDiagnostics(); });

  it("keeps uploads off until authenticated ingestion is verified", () => {
    expect(DIAGNOSTICS_SERVER_SYNC_ENABLED).toBe(false);
  });

  it("removes events only when the receiver answers for every event sent", () => {
    recordDiagnostic("network_lost", {}, NOW - 60_000);
    recordDiagnostic("network_restored", {}, NOW - 30_000);
    const sent = diagnosticHeartbeatBatch(NOW);
    expect(sent).toHaveLength(2);
    expect(settleHeartbeatBatch(sent, { diagnostics: { accepted: 1, rejected: 0 } })).toBe(0);
    expect(pendingDiagnostics()).toHaveLength(2);
    expect(settleHeartbeatBatch(sent, { diagnostics: { accepted: 1, rejected: 1 } })).toBe(2);
    expect(pendingDiagnostics()).toHaveLength(0);
  });

  it("keeps events when an older receiver gives no count, or the count is malformed", () => {
    recordDiagnostic("network_lost", {}, NOW - 60_000);
    const sent = diagnosticHeartbeatBatch(NOW);
    for (const reply of [null, undefined, {}, { diagnostics: null }, { diagnostics: { accepted: "1", rejected: 0 } },
      { diagnostics: { accepted: -1, rejected: 2 } }, { diagnostics: { accepted: 0.5, rejected: 1 } }, { ok: true }]) {
      expect(settleHeartbeatBatch(sent, reply)).toBe(0);
    }
    expect(pendingDiagnostics()).toHaveLength(1);
  });

  it("keeps the original observation time and leaves later events queued", () => {
    const first = recordDiagnostic("network_lost", {}, NOW - 3_600_000);
    const sent = diagnosticHeartbeatBatch(NOW);
    expect(sent[0].observed_at).toBe(new Date(NOW - 3_600_000).toISOString());
    const later = recordDiagnostic("network_restored", {}, NOW - 1_000);
    settleHeartbeatBatch(sent, { diagnostics: { accepted: 1, rejected: 0 } });
    expect(pendingDiagnostics().map((e) => e.id)).toEqual([later.id]);
    expect(first.id).not.toBe(later.id);
  });

  it("an empty batch never changes the queue", () => {
    recordDiagnostic("network_lost", {}, NOW - 60_000);
    expect(settleHeartbeatBatch([], { diagnostics: { accepted: 5, rejected: 0 } })).toBe(0);
    expect(pendingDiagnostics()).toHaveLength(1);
  });
});
