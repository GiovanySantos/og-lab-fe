import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';

import { readingFontStorageKey } from '../../lib/readingFont';
import { renderRoute } from '../../test/renderRoute';

afterEach(() => {
  window.localStorage.removeItem(readingFontStorageKey);
  delete document.documentElement.dataset['font'];
});

describe('the account menu', () => {
  it('opens from the avatar with «Perfil» and the reading font, and closes on Escape', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    const avatar = await screen.findByRole('button', { name: 'Conta' });
    expect(avatar).toHaveAttribute('aria-expanded', 'false');
    await user.click(avatar);

    expect(avatar).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('href', '/perfil');
    const fonts = screen.getByRole('group', { name: 'Fonte de leitura' });
    expect(within(fonts).getByRole('radio', { name: 'Padrão (Roboto)' })).toBeChecked();

    await user.keyboard('{Escape}');
    expect(avatar).toHaveAttribute('aria-expanded', 'false');
    expect(avatar).toHaveFocus();
    expect(screen.queryByRole('group', { name: 'Fonte de leitura' })).not.toBeInTheDocument();
  });

  it('switches to OpenDyslexic, keeps it on this device, and back to Roboto', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    await user.click(await screen.findByRole('button', { name: 'Conta' }));
    await user.click(screen.getByRole('radio', { name: 'OpenDyslexic' }));

    expect(screen.getByRole('radio', { name: 'OpenDyslexic' })).toBeChecked();
    expect(document.documentElement.dataset['font']).toBe('dyslexic');
    expect(window.localStorage.getItem(readingFontStorageKey)).toBe('dyslexic');

    await user.click(screen.getByRole('radio', { name: 'Padrão (Roboto)' }));
    expect(document.documentElement).not.toHaveAttribute('data-font');
    expect(window.localStorage.getItem(readingFontStorageKey)).toBeNull();
  });

  it('closes when a press lands outside it', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    const avatar = await screen.findByRole('button', { name: 'Conta' });
    await user.click(avatar);
    await user.click(document.body);

    expect(avatar).toHaveAttribute('aria-expanded', 'false');
  });
});
