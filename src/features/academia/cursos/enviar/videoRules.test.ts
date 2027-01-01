import { describe, expect, it } from 'vitest';

import {
  estimatedOutputBytes,
  formatBytes,
  formatDateTime,
  formatDuration,
  matchesApprovedDuration,
  outputDimensions,
  outputFrameRate,
  refuseFile,
  videoInvalidMessages,
} from './videoRules';
import { videoInvalidReasons } from '../../api/recordedCoursesContract';

const limits = { maxDurationSeconds: 3600, maxSizeBytes: 734_003_200, maxVideosPerModule: 10 };
const space = { usedBytes: 2_400_000_000, ceilingBytes: 6_000_000_000, paused: false };
const probe = (durationSeconds: number) => ({ durationSeconds, width: 1920, height: 1080, hasAudio: true });

describe('the lesson video rules', () => {
  it('fits the picture in 1280 × 720, keeping its proportions, never scaling up, in even pixels', () => {
    expect(outputDimensions(1920, 1080)).toEqual({ width: 1280, height: 720 });
    expect(outputDimensions(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(outputDimensions(1080, 1920)).toEqual({ width: 404, height: 720 });
    expect(outputDimensions(640, 480)).toEqual({ width: 640, height: 480 });
    expect(outputDimensions(1281, 541)).toEqual({ width: 1280, height: 540 });
    expect(outputDimensions(1, 1)).toEqual({ width: 2, height: 2 });
  });

  it('keeps the frame rate at most 30, and 30 when it cannot be read', () => {
    expect(outputFrameRate(59.94)).toBe(30);
    expect(outputFrameRate(23.976)).toBe(24);
    expect(outputFrameRate(null)).toBe(30);
    expect(outputFrameRate(Number.POSITIVE_INFINITY)).toBe(30);
    expect(outputFrameRate(0)).toBe(30);
  });

  it('estimates the converted size from the two bitrates and the length', () => {
    expect(estimatedOutputBytes(905)).toBe(Math.ceil((905 * 1_396_000 * 1.05) / 8));
    expect(estimatedOutputBytes(3600)).toBeLessThan(limits.maxSizeBytes);
  });

  it('refuses at once a file over the length, the size or the space left', () => {
    expect(refuseFile(probe(900), limits, space)).toBeNull();
    expect(refuseFile(probe(3601), limits, space)).toBe('tooLong');
    expect(refuseFile(probe(3600), { ...limits, maxSizeBytes: 10_485_760 }, space)).toBe('tooLarge');
    expect(refuseFile(probe(900), limits, { ...space, usedBytes: 5_990_000_000 })).toBe('noSpace');
    expect(refuseFile(probe(900), limits, { ...space, usedBytes: 7_000_000_000 })).toBe('noSpace');
  });

  it('accepts the approved length within 60 seconds', () => {
    expect(matchesApprovedDuration({ durationSeconds: 1140 }, 1200)).toBe(true);
    expect(matchesApprovedDuration({ durationSeconds: 1140 }, 1080)).toBe(true);
    expect(matchesApprovedDuration({ durationSeconds: 1140 }, 1201)).toBe(false);
  });

  it('tells every check failure in pt-BR', () => {
    expect(Object.keys(videoInvalidMessages).sort()).toEqual([...videoInvalidReasons].sort());
  });

  it('formats sizes, lengths and instants for the screen', () => {
    expect(formatBytes(6_000_000_000)).toBe('6 GB');
    expect(formatBytes(2_400_000_000)).toBe('2,4 GB');
    expect(formatBytes(149_946_368)).toBe('149,9 MB');
    expect(formatBytes(-5)).toBe('0 MB');
    expect(formatDuration(905)).toBe('15 min 05 s');
    expect(formatDuration(3720)).toBe('1 h 02 min');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(-3)).toBe('0 s');
    expect(formatDateTime('2027-01-05T14:10:00.000Z')).toMatch(/5 de jan\.?,? 11:10/);
  });
});
