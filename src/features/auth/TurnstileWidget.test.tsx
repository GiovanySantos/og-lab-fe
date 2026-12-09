import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { installFakeTurnstile } from '../../test/fakeTurnstile';
import { TurnstileWidget, compactBelowPx, loadFailedMessage } from './TurnstileWidget';

describe('TurnstileWidget', () => {
  it('draws the compact widget where the box is narrower than 300 px (320 px screens)', async () => {
    const turnstile = installFakeTurnstile();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(compactBelowPx - 12);

    render(<TurnstileWidget onToken={() => undefined} resetSignal={0} />);

    await waitFor(() => {
      expect(turnstile.rendered).toHaveLength(1);
    });
    expect(turnstile.latest().options.size).toBe('compact');
  });

  it('draws the flexible widget on a wider box', async () => {
    const turnstile = installFakeTurnstile();
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400);

    render(<TurnstileWidget onToken={() => undefined} resetSignal={0} />);

    await waitFor(() => {
      expect(turnstile.rendered).toHaveLength(1);
    });
    expect(turnstile.latest().options.size).toBe('flexible');
  });

  it('says the check could not load when Turnstile draws no widget', async () => {
    installFakeTurnstile();
    const onToken = vi.fn();
    Reflect.set(window, 'turnstile', { render: () => undefined, reset: () => undefined, remove: () => undefined });

    render(<TurnstileWidget onToken={onToken} resetSignal={0} />);

    expect(await screen.findByText(loadFailedMessage)).toHaveAttribute('role', 'alert');
    expect(onToken).toHaveBeenCalledWith(null);
  });

  it('hands the token over, forgets it on a reset, and removes the widget when it goes', async () => {
    const turnstile = installFakeTurnstile();
    const onToken = vi.fn();
    const { rerender, unmount } = render(<TurnstileWidget onToken={onToken} resetSignal={0} />);

    await waitFor(() => {
      expect(turnstile.rendered).toHaveLength(1);
    });
    turnstile.solve('token-1');
    expect(onToken).toHaveBeenLastCalledWith('token-1');

    rerender(<TurnstileWidget onToken={onToken} resetSignal={1} />);
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(turnstile.resets).toEqual(['widget-1']);

    unmount();
    expect(turnstile.removed).toEqual(['widget-1']);
  });

  it('shows «Carregando a verificação…» until the widget is drawn', async () => {
    installFakeTurnstile();

    render(<TurnstileWidget onToken={() => undefined} resetSignal={0} />);

    expect(screen.getByRole('status')).toHaveTextContent('Carregando a verificação…');
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('');
    });
  });
});
