import { useEffect, useState } from "react";

/**
 * Becomes true once `ready` is first true, or after `maxWaitMs`, and then stays true.
 * Lets secondary sections wait for the essential read without ever waiting forever.
 */
export function useAfterFirstLoad(ready: boolean, maxWaitMs: number): boolean {
  const [done, setDone] = useState(ready);
  useEffect(() => {
    if (done) return;
    if (ready) { setDone(true); return; }
    const timer = setTimeout(() => setDone(true), maxWaitMs);
    return () => clearTimeout(timer);
  }, [ready, done, maxWaitMs]);
  return done || ready;
}
