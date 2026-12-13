import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useReached } from './useReached';

const now = Date.parse('2026-12-13T14:00:00-03:00');
const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;

describe('an instant a screen waits for', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is reached at its minute, with nobody touching the page', () => {
    const { result } = renderHook(() => useReached(now + 90 * minuteMs));

    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(90 * minuteMs - 1);
    });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('is not reached at once when it is further than a timer can count', () => {
    const { result } = renderHook(() => useReached(now + 100 * dayMs));

    act(() => {
      vi.advanceTimersByTime(dayMs);
    });
    expect(result.current).toBe(false);
  });

  it('follows an instant that moves, and may never come', () => {
    const { result, rerender, unmount } = renderHook(({ instant }) => useReached(instant), {
      initialProps: { instant: now - minuteMs },
    });

    expect(result.current).toBe(true);
    rerender({ instant: Number.POSITIVE_INFINITY });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(10 * minuteMs);
    });
    // Moved to a time that has passed since the last look at the clock.
    rerender({ instant: now + 5 * minuteMs });
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(result.current).toBe(true);

    rerender({ instant: now + dayMs });
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
