import { useEffect, useState } from 'react';

/** The clock is looked at this often at least: a timer counts 24 days at most, and stops while a computer sleeps. */
const longestWaitMs = 60_000 * 10;

/** Whether `instant` (in epoch milliseconds) has come. The screen changes by itself when it does. */
export function useReached(instant: number): boolean {
  const [now, setNow] = useState(() => Date.now());
  const reached = now >= instant;

  useEffect(() => {
    if (reached) {
      return undefined;
    }
    const timer = setTimeout(
      () => {
        setNow(Date.now());
      },
      Math.min(Math.max(instant - Date.now(), 0), longestWaitMs),
    );

    return () => {
      clearTimeout(timer);
    };
  }, [instant, now, reached]);

  return reached;
}
