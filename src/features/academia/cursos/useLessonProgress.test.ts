import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import progressCompleted from '../../../../contracts/academy/v1/progress.completed.json';
import { learningApi } from './api/learningApi';
import { progressIntervalMs, useLessonProgress } from './useLessonProgress';

const lessonId = '2f8a1c40-6d2e-4f3a-9b04-7c8d9e0f1a03';

function videoAt(seconds: number): HTMLVideoElement {
  const video = document.createElement('video');
  Object.defineProperty(video, 'currentTime', { value: seconds, writable: true });
  return video;
}

function eventOf(video: HTMLVideoElement) {
  return { currentTarget: video };
}

describe('useLessonProgress', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reports every 15 s while playing, then on pause, never the same second twice', async () => {
    const report = vi.spyOn(learningApi, 'reportProgress').mockResolvedValue(progressCompleted.body);
    const onResult = vi.fn();
    const { result } = renderHook(() => useLessonProgress(lessonId, onResult));
    const video = videoAt(30);

    act(() => {
      result.current.onPlay(eventOf(video));
    });
    expect(report).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(progressIntervalMs);
    });
    expect(report).toHaveBeenLastCalledWith(lessonId, 30);
    expect(onResult).toHaveBeenCalledWith(progressCompleted.body);

    // The video stood still: the same second is not sent again.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(progressIntervalMs);
    });
    expect(report).toHaveBeenCalledTimes(1);

    video.currentTime = 44.7;
    await act(async () => {
      result.current.onPause(eventOf(video));
      await Promise.resolve();
    });
    expect(report).toHaveBeenLastCalledWith(lessonId, 44);

    // Paused: no more reports.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(progressIntervalMs * 2);
    });
    expect(report).toHaveBeenCalledTimes(2);
  });

  it('reports at the end, and sends a position again after a failed report', async () => {
    const report = vi.spyOn(learningApi, 'reportProgress').mockRejectedValueOnce(new Error('down')).mockResolvedValue(progressCompleted.body);
    const { result } = renderHook(() => useLessonProgress(lessonId, vi.fn()));
    const video = videoAt(1084);

    await act(async () => {
      result.current.onEnded(eventOf(video));
      await Promise.resolve();
    });
    await act(async () => {
      result.current.onPause(eventOf(video));
      await Promise.resolve();
    });

    expect(report).toHaveBeenCalledTimes(2);
    expect(report).toHaveBeenLastCalledWith(lessonId, 1084);
  });

  it('reports where the video was when the player goes away while it plays', () => {
    const report = vi.spyOn(learningApi, 'reportProgress').mockResolvedValue(progressCompleted.body);
    const { result, unmount } = renderHook(() => useLessonProgress(lessonId, vi.fn()));
    const video = videoAt(120);

    act(() => {
      result.current.onPlay(eventOf(video));
      result.current.onPlay(eventOf(video));
    });
    unmount();

    expect(report).toHaveBeenCalledOnce();
    expect(report).toHaveBeenCalledWith(lessonId, 120);
  });

  it('sends nothing when the player goes away paused', () => {
    const report = vi.spyOn(learningApi, 'reportProgress').mockResolvedValue(progressCompleted.body);
    const { unmount } = renderHook(() => useLessonProgress(lessonId, vi.fn()));

    unmount();

    expect(report).not.toHaveBeenCalled();
  });
});
