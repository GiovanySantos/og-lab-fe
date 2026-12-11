import { useEffect, useState } from 'react';

/** How long a search waits after the last key before it asks. */
export const searchDebounceMs = 300;

/** What was typed in a search field, NFC and trimmed, once the typing has paused. */
export function useDebouncedSearch(value: string, ms: number = searchDebounceMs): string {
  const [settled, setSettled] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSettled(value.normalize('NFC').trim());
    }, ms);
    return () => {
      clearTimeout(timer);
    };
  }, [value, ms]);
  return settled;
}
