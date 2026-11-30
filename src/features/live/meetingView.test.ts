import { describe, expect, it, vi } from 'vitest';

import { pickMeetingView, touchDeviceQuery } from './meetingView';

function mediaWindow(touch: boolean) {
  const matchMedia = vi.fn((query: string) => ({ matches: touch && query === touchDeviceQuery }));
  return { matchMedia };
}

describe('pickMeetingView', () => {
  it('picks Client View for a coarse pointer without hover, as on phones and tablets', () => {
    const win = mediaWindow(true);

    expect(pickMeetingView(win)).toBe('client');
    expect(win.matchMedia).toHaveBeenCalledExactlyOnceWith('(hover: none) and (pointer: coarse)');
  });

  it('picks Component View anywhere else', () => {
    expect(pickMeetingView(mediaWindow(false))).toBe('component');
  });

  it('picks Component View when the browser cannot answer the query', () => {
    expect(pickMeetingView({})).toBe('component');
  });
});
