import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ErrorToastHost } from './ErrorToast';
import { errorToastMs, showErrorToast } from './errorToast';

const missingChannel = { title: 'Falta para enviar: Um canal.', detail: 'Adicione pelo menos um canal em «Onde você publica».' };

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

  it('shows what failed in the middle of the window and hides it after its time', () => {
    const { container } = render(<ErrorToastHost />);

    act(() => {
      showErrorToast(missingChannel);
    });

    expect(toast(container)).toHaveAttribute('data-popover-open');
    expect(toast(container)).toHaveTextContent(`${missingChannel.title}${missingChannel.detail}`);

    act(() => {
      vi.advanceTimersByTime(errorToastMs);
    });
    expect(toast(container)).not.toHaveAttribute('data-popover-open');
  });

  it('restarts its time when the same failure comes again', () => {
    const { container } = render(<ErrorToastHost />);

    act(() => {
      showErrorToast(missingChannel);
    });
    act(() => {
      vi.advanceTimersByTime(errorToastMs - 1000);
      showErrorToast(missingChannel);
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

    showErrorToast(missingChannel);

    expect(element).not.toHaveAttribute('data-popover-open');
  });
});
