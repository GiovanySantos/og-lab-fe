import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorToastHost } from './ErrorToast';
import { errorToastDetails, errorToastMs, errorToastTitle, showErrorToast } from './errorToast';

function toast(container: HTMLElement): HTMLElement {
  const element = container.querySelector<HTMLElement>('[data-error-toast]');
  if (element === null) {
    throw new Error('no error toast');
  }
  return element;
}

describe('ErrorToastHost', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts hidden, as a manual popover kept from assistive technology', () => {
    const { container } = render(<ErrorToastHost />);

    expect(toast(container)).toHaveAttribute('popover', 'manual');
    expect(toast(container)).toHaveAttribute('aria-hidden', 'true');
    expect(toast(container)).not.toHaveAttribute('data-popover-open');
  });

  it('shows the failure in the middle of the window and hides it after its time', () => {
    const { container } = render(<ErrorToastHost />);

    act(() => {
      showErrorToast(errorToastDetails.server);
    });

    expect(toast(container)).toHaveAttribute('data-popover-open');
    expect(toast(container)).toHaveTextContent(`${errorToastTitle}${errorToastDetails.server}`);

    act(() => {
      vi.advanceTimersByTime(errorToastMs);
    });
    expect(toast(container)).not.toHaveAttribute('data-popover-open');
  });

  it('restarts its time when the same failure comes again', () => {
    const { container } = render(<ErrorToastHost />);

    act(() => {
      showErrorToast(errorToastDetails.network);
    });
    act(() => {
      vi.advanceTimersByTime(errorToastMs - 1000);
      showErrorToast(errorToastDetails.network);
    });
    act(() => {
      vi.advanceTimersByTime(errorToastMs - 1000);
    });

    expect(toast(container)).toHaveAttribute('data-popover-open');
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(toast(container)).not.toHaveAttribute('data-popover-open');
  });

  it('stops listening once unmounted', () => {
    const { container, unmount } = render(<ErrorToastHost />);
    const element = toast(container);
    unmount();

    showErrorToast(errorToastDetails.refused);

    expect(element).not.toHaveAttribute('data-popover-open');
  });
});
