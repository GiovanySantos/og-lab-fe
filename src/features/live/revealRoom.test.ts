import { describe, expect, it, vi } from 'vitest';

import { reducedMotionQuery, revealRoom } from './revealRoom';

function mediaWindow(reduced: boolean) {
  return { matchMedia: vi.fn((query: string) => ({ matches: reduced && query === reducedMotionQuery })) };
}

describe('revealRoom', () => {
  it('scrolls the host to the top once, smoothly, when motion is allowed', () => {
    const host = { scrollIntoView: vi.fn() };
    const win = mediaWindow(false);

    revealRoom(host, win);

    expect(win.matchMedia).toHaveBeenCalledExactlyOnceWith('(prefers-reduced-motion: reduce)');
    expect(host.scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' });
  });

  it('jumps there at once under reduced motion', () => {
    const host = { scrollIntoView: vi.fn() };

    revealRoom(host, mediaWindow(true));

    expect(host.scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'instant' });
  });

  it('scrolls smoothly where the window cannot tell, and does nothing where the host cannot scroll', () => {
    const host = { scrollIntoView: vi.fn() };

    revealRoom(host, {});
    expect(host.scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start', behavior: 'smooth' });
    expect(() => {
      revealRoom({}, mediaWindow(true));
    }).not.toThrow();
  });
});
