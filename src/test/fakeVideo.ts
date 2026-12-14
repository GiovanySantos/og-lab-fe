import { act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

export interface FakeVideo {
  readonly element: HTMLVideoElement;
  /** The file's header arrives. */
  readonly load: (duration: number) => void;
  /** The picture starts to move. */
  readonly start: () => void;
  /** The video plays on to `seconds`. */
  readonly playTo: (seconds: number) => void;
  readonly pause: () => void;
  readonly end: () => void;
  readonly fail: () => void;
}

/**
 * jsdom has no media: `play` and `pause` only record their calls, and the returned hand plays
 * the browser's part, event by event, on the `<video>` in `container`.
 */
export function stubMedia() {
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);

  return { play, pause };
}

export function fakeVideo(container: ParentNode): FakeVideo {
  const element = container.querySelector('video');

  if (element === null) {
    throw new Error('No video on the screen.');
  }

  let time = 0;
  let length = Number.NaN;

  Object.defineProperty(element, 'currentTime', {
    configurable: true,
    get: () => time,
    set: (next: number) => {
      time = next;
      fireEvent.seeking(element);
      fireEvent.seeked(element);
    },
  });
  Object.defineProperty(element, 'duration', { configurable: true, get: () => length });

  return {
    element,
    load: (duration) => {
      length = duration;
      time = 0;
      fireEvent.loadStart(element);
      fireEvent.loadedMetadata(element);
    },
    start: () => {
      fireEvent.playing(element);
    },
    playTo: (seconds) => {
      time = seconds;
      fireEvent.timeUpdate(element);
    },
    pause: () => {
      fireEvent.pause(element);
    },
    end: () => {
      time = length;
      fireEvent.pause(element);
      fireEvent.ended(element);
    },
    fail: () => {
      act(() => {
        element.dispatchEvent(new Event('error'));
      });
    },
  };
}
