import { describe, expect, it } from 'vitest';

import { placeTooltip } from './tooltipPlacement';

const viewport = { width: 1366, height: 768 };
const tip = { width: 100, height: 28 };

describe('placeTooltip', () => {
  it('opens under the button, its right edge on the button’s, 8 px apart', () => {
    expect(placeTooltip({ top: 100, bottom: 136, right: 500 }, tip, 'below', viewport)).toEqual({ top: 144, left: 400 });
  });

  it('opens above the button when asked', () => {
    expect(placeTooltip({ top: 100, bottom: 136, right: 500 }, tip, 'above', viewport)).toEqual({ top: 64, left: 400 });
  });

  it('goes above when there is no room under the button', () => {
    expect(placeTooltip({ top: 720, bottom: 756, right: 500 }, tip, 'below', viewport).top).toBe(684);
  });

  it('goes under when there is no room above the button', () => {
    expect(placeTooltip({ top: 10, bottom: 46, right: 500 }, tip, 'above', viewport).top).toBe(54);
  });

  it('keeps the side asked for when neither side has room', () => {
    const short = { width: 1366, height: 60 };
    const button = { top: 12, bottom: 48, right: 500 };

    expect(placeTooltip(button, tip, 'below', short).top).toBe(56);
    expect(placeTooltip(button, tip, 'above', short).top).toBe(-24);
  });

  it('stays inside the window at the left edge, as «Anexar foto» at a box’s start', () => {
    expect(placeTooltip({ top: 100, bottom: 136, right: 40 }, tip, 'above', viewport).left).toBe(8);
  });

  it('stays inside the window at the right edge', () => {
    expect(placeTooltip({ top: 100, bottom: 136, right: 1380 }, tip, 'below', viewport).left).toBe(1258);
  });
});
