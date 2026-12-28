import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { ConversationBar } from './ConversationBar';

const back = { to: '/diarios', label: 'Diários' } as const;

describe('ConversationBar', () => {
  it('names the way back, holds the title and the actions', () => {
    render(
      <MemoryRouter>
        <ConversationBar titleId="t" title="Northern Lights no armário" back={back} actions={<button type="button">Fixar</button>} />
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Voltar a Diários' })).toHaveAttribute('href', '/diarios');
    expect(screen.getByRole('heading', { level: 2, name: 'Northern Lights no armário' })).toHaveAttribute('id', 't');
    expect(screen.getByRole('button', { name: 'Fixar' })).toBeInTheDocument();
  });

  it('shows a subtitle as plain text when it has no details', () => {
    render(
      <MemoryRouter>
        <ConversationBar titleId="t" title="Boteco" back={back} subtitle="Conversa livre" />
      </MemoryRouter>,
    );

    expect(screen.getByText('Conversa livre').tagName).toBe('P');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('opens and closes the details from the subtitle', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ConversationBar titleId="t" title="Boteco" back={back} subtitle="por @aninha" details={<p>Northern Lights</p>} />
      </MemoryRouter>,
    );
    const summary = screen.getByRole('button', { name: 'por @aninha' });

    expect(screen.getByText('Northern Lights')).not.toBeVisible();
    await user.click(summary);
    expect(summary).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Northern Lights')).toBeVisible();
    await user.click(summary);
    expect(screen.getByText('Northern Lights')).not.toBeVisible();
  });
});
