import { describe, expect, it, vi } from 'vitest';
import { createPushListenerLifetime } from '../pushListenerLifetime';
import { invalidateStartupAccount, setStartupAccount } from '../startupSession';

describe('owned push listener lifetime', () => {
  it('removes a listener that resolves after logout and refuses its old lifetime', async () => {
    setStartupAccount('first');
    const life = createPushListenerLifetime();
    let resolve!: (v: { remove: () => Promise<void> }) => void;
    let current!: () => boolean;
    const remove = vi.fn(async () => {});
    const pending = life.start('first', async (valid, add) => {
      current = valid;
      await add(new Promise(r => { resolve = r; }));
    });
    await Promise.resolve();
    invalidateStartupAccount(); life.stop();
    resolve({ remove }); await pending;
    expect(current()).toBe(false);
    expect(remove).toHaveBeenCalledTimes(1);
    setStartupAccount(undefined);
  });
  it('cleans partial setup failures and permits a fresh retry', async () => {
    const life = createPushListenerLifetime();
    const remove = vi.fn(async () => {});
    await expect(life.start('a', async (_, add) => { await add(Promise.resolve({ remove })); throw new Error('setup failed'); })).rejects.toThrow('setup failed');
    expect(remove).toHaveBeenCalledTimes(1);
    const setup = vi.fn(async () => {});
    await life.start('a', setup); expect(setup).toHaveBeenCalledTimes(1); life.stop();
  });
  it('invalidates all owned callbacks even when native removal throws', async () => {
    const life = createPushListenerLifetime();
    let current!: () => boolean;
    await life.start('a', async (valid, add) => {
      current = valid;
      await add(Promise.resolve({ remove: () => { throw new Error('native unavailable'); } }));
    });
    expect(() => life.stop()).not.toThrow();
    expect(current()).toBe(false);
  });
});