import { describe, it, expect } from "vitest";
import { decideHeartbeat, parseMode, ownWorkerId } from "../../../docs/heartbeat-ownership-2026-12-09/heartbeat_enforce";

describe("staged heartbeat enforcement", () => {
  it("unknown modes stay observe-only", () => {
    expect(parseMode(undefined)).toBe("observe");
    expect(parseMode("FULL")).toBe("observe");
  });
  it("token mode never accepts another worker's alert token", () => {
    for (const o of ["session_mismatch", "legacy_anon", "no_auth_header", "session_invalid", "audit_error", null] as const) {
      expect(decideHeartbeat(o, "token", true)).toMatchObject({ writeHeartbeat: true, acceptToken: false });
    }
    expect(decideHeartbeat("session_match", "token", true).acceptToken).toBe(true);
  });
  it("full mode refuses anything but the signed-in worker's own id", () => {
    expect(decideHeartbeat("session_mismatch", "full", true)).toMatchObject({ writeHeartbeat: false, status: 403 });
    expect(decideHeartbeat("legacy_anon", "full", true)).toMatchObject({ writeHeartbeat: false, status: 401 });
    expect(decideHeartbeat(null, "full", true)).toMatchObject({ writeHeartbeat: false, status: 503 });
    expect(decideHeartbeat("session_match", "full", true)).toMatchObject({ writeHeartbeat: true, acceptToken: true });
  });
  it("missing worker id is refused in every mode", () => {
    for (const m of ["observe", "token", "full"] as const) expect(decideHeartbeat("session_match", m, false).status).toBe(400);
  });
  it("legacy workers whose id is the login id still match", async () => {
    const rows: Record<string, string> = { "id:u1": "u1" };
    expect(await ownWorkerId("u1", async (c, v) => rows[`${c}:${v}`] ?? null)).toBe("u1");
  });
});
