import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { betaTriageHandlers } from '../../mocks/betaTriageHandlers';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { CountBadge, CountNote } from './CountBadge';

/** The phone's layout: `matchMedia` says the pill's query does not match. */
function emulatePhoneLayout() {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query !== '(min-width: 48rem)' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the count of reports waiting for triage', () => {
  it('caps the number it draws at 99+, and says what it counts to screen readers', () => {
    render(
      <>
        <CountBadge count={142} />
        <CountNote id="note">142 relatos sem problema</CountNote>
      </>,
    );

    expect(screen.getByText('99+')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('142 relatos sem problema')).toHaveAttribute('id', 'note');
    expect(screen.getByText('142 relatos sem problema')).not.toBeVisible();
  });

  it('marks «Gestão» in the side menu, its name kept', async () => {
    renderRoute('/', { session: 'admin' });
    const gestao = await screen.findByRole('link', { name: 'Gestão' });

    expect(await within(gestao).findByText('2')).toHaveAttribute('aria-hidden', 'true');
    expect(gestao).toHaveAccessibleDescription('2 relatos sem problema');
    expect(screen.getByRole('link', { name: 'Dados' })).not.toHaveAttribute('aria-describedby');
  });

  it('marks «Mais» and «Gestão» inside it on a phone', async () => {
    emulatePhoneLayout();
    const user = userEvent.setup();
    renderRoute('/diarios', { session: 'admin' });
    const bar = await screen.findByRole('navigation', { name: 'Principal' });
    const more = within(bar).getByRole('button', { name: 'Mais' });

    await within(more).findByText('2');
    expect(more).toHaveAccessibleDescription('Gestão: 2 relatos sem problema');
    await user.click(more);
    const sheet = screen.getByRole('dialog', { name: 'Mais' });
    expect(within(sheet).getByRole('link', { name: 'Gestão' })).toHaveAccessibleDescription('2 relatos sem problema');
    expect(within(sheet).getByRole('link', { name: 'Dados' })).not.toHaveAttribute('aria-describedby');
  });

  it('draws nothing when none waits', async () => {
    server.use(...betaTriageHandlers('empty'));
    emulatePhoneLayout();
    const user = userEvent.setup();
    renderRoute('/diarios', { session: 'admin' });
    const bar = await screen.findByRole('navigation', { name: 'Principal' });
    await user.click(within(bar).getByRole('button', { name: 'Mais' }));
    const gestao = within(screen.getByRole('dialog', { name: 'Mais' })).getByRole('link', { name: 'Gestão' });

    expect(gestao).not.toHaveAttribute('aria-describedby');
    expect(within(bar).getByRole('button', { name: 'Mais' })).not.toHaveAttribute('aria-describedby');
  });

  it('draws nothing on the desktop menu when none waits', async () => {
    server.use(...betaTriageHandlers('empty'));
    renderRoute('/', { session: 'admin' });
    const gestao = await screen.findByRole('link', { name: 'Gestão' });

    expect(gestao).not.toHaveAttribute('aria-describedby');
  });
});
