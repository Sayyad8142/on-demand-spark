import { describe, expect, it } from 'vitest';
import { captureStartupLifetime, captureStartupScope, invalidateStartupAccount, setStartupAccount } from '../startupSession';
describe('connectivity request account lifetime', () => {
  it('pre-identity cancellation does not grant identity and expires on adoption', () => {
    setStartupAccount(null); const pending = captureStartupLifetime();
    expect(pending.current()).toBe(true); expect(captureStartupScope('a').current()).toBe(false);
    setStartupAccount('a'); expect(pending.current()).toBe(false); expect(pending.signal.aborted).toBe(true);
  });
  it('logout aborts pending HTTP work even if the same account signs in again', () => {
    setStartupAccount('A'); const old=captureStartupScope('A'); invalidateStartupAccount(); setStartupAccount('A');
    expect(old.signal.aborted).toBe(true); expect(old.current()).toBe(false); expect(captureStartupScope('A').current()).toBe(true);
  });
  it('account switch aborts old requests but stable account adoption does not', () => {
    setStartupAccount('A'); const old=captureStartupScope('A'); setStartupAccount('A'); expect(old.signal.aborted).toBe(false);
    setStartupAccount('B'); expect(old.signal.aborted).toBe(true); expect(captureStartupScope('A').current()).toBe(false);
  });
});
