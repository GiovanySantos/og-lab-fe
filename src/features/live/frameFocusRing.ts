/** On the frame host while the frame holds focus that came from the keyboard. */
export const frameFocusAttribute = 'data-frame-focus-visible';

type Modality = 'keyboard' | 'pointer';

interface ModalityState {
  current: Modality | null;
}

const modalities = new WeakMap<Document, ModalityState>();

/**
 * Starts following, once per document, whether the last input was a key or a pointer press,
 * as the browsers' own `:focus-visible` heuristic does: a key without Alt, Ctrl or Meta makes
 * it the keyboard, a pointer press the pointer. It has to run before the press that joins,
 * since the frame only exists once the join is accepted.
 */
export function trackInputModality(doc: Document): void {
  if (modalities.has(doc)) {
    return;
  }

  const state: ModalityState = { current: null };

  modalities.set(doc, state);
  doc.addEventListener(
    'keydown',
    (event) => {
      if (!event.altKey && !event.ctrlKey && !event.metaKey) {
        state.current = 'keyboard';
      }
    },
    true,
  );
  doc.addEventListener(
    'pointerdown',
    () => {
      state.current = 'pointer';
    },
    true,
  );
}

export interface FrameRing {
  /** Reads focus again; the client calls it right after its own `frame.focus()`. */
  readonly check: () => void;
  readonly stop: () => void;
}

/**
 * The kit's ring for a frame, drawn on its host. No engine matches `iframe:focus-visible`, and
 * `:focus-within` on the host matches only in Chromium and after a click too (T9, UX-R N2). So
 * the host gets the attribute when focus enters the frame and the last input was a key, and
 * loses it when focus leaves. A press inside the frame never reaches this document, so the
 * pointer moving into the frame counts as the pointer.
 */
export function followFrameFocus(host: HTMLElement, frame: HTMLIFrameElement): FrameRing {
  const doc = host.ownerDocument;
  const win = doc.defaultView;

  trackInputModality(doc);

  const state = modalities.get(doc);
  let inFrame = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  // Only a change of focus decides: the ring stays while focus stays in the frame.
  const sync = (): void => {
    const now = doc.activeElement === frame;

    if (now === inFrame) {
      return;
    }
    inFrame = now;
    host.toggleAttribute(frameFocusAttribute, now && state?.current === 'keyboard');
  };
  // The window's blur comes before `activeElement` names the frame in some engines.
  const syncSoon = (): void => {
    clearTimeout(timer);
    timer = setTimeout(sync, 0);
  };
  const pointerInside = (): void => {
    if (state !== undefined) {
      state.current = 'pointer';
    }
  };

  frame.addEventListener('focus', sync);
  frame.addEventListener('pointerover', pointerInside);
  doc.addEventListener('focusin', sync, true);
  win?.addEventListener('blur', syncSoon);
  win?.addEventListener('focus', sync);

  return {
    check: sync,
    stop: () => {
      clearTimeout(timer);
      frame.removeEventListener('focus', sync);
      frame.removeEventListener('pointerover', pointerInside);
      doc.removeEventListener('focusin', sync, true);
      win?.removeEventListener('blur', syncSoon);
      win?.removeEventListener('focus', sync);
      host.removeAttribute(frameFocusAttribute);
    },
  };
}
