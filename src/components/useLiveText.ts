import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The text of a live region (`role="alert"` or `role="status"`) that is written a moment after
 * it is emptied: `clear` empties it at once, and `announceLater` writes the message in the frame
 * after the one that drew it empty, so a repeated message is still a change and is read again.
 * `announce` does both. A status line written after a dialog closes uses it too, so the text
 * lands after focus went back to the page and is not cut off by that move.
 */
export function useLiveText() {
  const [text, setText] = useState('');
  // The animation frame that will write the next message, if one is waiting.
  const frame = useRef(0);

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
    },
    [],
  );

  const clear = useCallback(() => {
    cancelAnimationFrame(frame.current);
    setText('');
  }, []);

  const announceLater = useCallback((message: string) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(() => {
        setText(message);
      });
    });
  }, []);

  const announce = useCallback(
    (message: string) => {
      clear();
      announceLater(message);
    },
    [clear, announceLater],
  );

  return { text, clear, announceLater, announce };
}
