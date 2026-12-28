import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { usePhoneFullScreen } from './phoneFullScreen';

describe('usePhoneFullScreen', () => {
  it('marks the document while any screen holds it, and only then', () => {
    const root = document.documentElement;
    const first = renderHook(({ active }) => {
      usePhoneFullScreen(active);
    }, { initialProps: { active: false } });
    expect(root).not.toHaveAttribute('data-phone-full');

    first.rerender({ active: true });
    const second = renderHook(() => {
      usePhoneFullScreen(true);
    });
    expect(root).toHaveAttribute('data-phone-full');

    first.unmount();
    expect(root).toHaveAttribute('data-phone-full');
    second.unmount();
    expect(root).not.toHaveAttribute('data-phone-full');
  });
});
