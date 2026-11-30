import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import passwordWeak from '../../../contracts/session/v1/password.weak.json';
import { anaId, findMockAccount } from '../../mocks/mockDirectory';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from './authClient';

const longPhrase = 'uma frase longa que é só minha';

function newPasswordField() {
  return screen.getByLabelText('Nova senha');
}

function confirmationField() {
  return screen.getByLabelText('Repita a nova senha');
}

/** Bruno signs in with his temporary password, starting from `path`. */
async function signInAsBruno(user: UserEvent, path: string) {
  const rendered = renderRoute(path, { authClient: createTestAuthClient() });

  await user.type(await screen.findByLabelText('E-mail'), 'bruno.lima@example.com');
  await user.type(screen.getByLabelText('Senha'), 'temporaria');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
  await screen.findByRole('heading', { level: 1, name: 'Trocar senha' });
  return rendered;
}

async function submit(user: UserEvent, password: string, confirmation = password) {
  await user.clear(newPasswordField());
  await user.clear(confirmationField());
  if (password !== '') {
    await user.type(newPasswordField(), password);
  }
  if (confirmation !== '') {
    await user.type(confirmationField(), confirmation);
  }
  await user.click(screen.getByRole('button', { name: 'Salvar senha' }));
}

describe('/trocar-senha (criterion 17)', () => {
  it('receives every private path while the change is pending, keeping voltar', async () => {
    const user = userEvent.setup();
    const { router } = await signInAsBruno(user, '/gestao/cargos');

    expect(router.state.location.pathname).toBe('/trocar-senha');
    expect(router.state.location.search).toBe('?voltar=%2Fgestao%2Fcargos');
    const title = screen.getByRole('heading', { level: 1, name: 'Trocar senha' });
    expect(title).toHaveFocus();
    expect(title).toHaveAccessibleDescription('Sua senha atual é temporária. Crie uma senha sua para continuar.');
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();

    await router.navigate('/academia');

    await waitFor(() => {
      expect(router.state.location.search).toBe('?voltar=%2Facademia');
    });
    expect(router.state.location.pathname).toBe('/trocar-senha');
  });

  it('declares both fields for password managers, with no maxlength, and takes pasted text', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(sessionPaths.password);
    await signInAsBruno(user, '/academia');

    for (const field of [newPasswordField(), confirmationField()]) {
      expect(field).toHaveAttribute('type', 'password');
      expect(field).toHaveAttribute('autocomplete', 'new-password');
      expect(field).not.toHaveAttribute('maxlength');
    }
    expect(newPasswordField()).toHaveAccessibleDescription(
      'Pelo menos 15 caracteres. Uma frase com algumas palavras funciona bem.',
    );

    await user.click(newPasswordField());
    await user.paste(longPhrase);
    await user.click(confirmationField());
    await user.paste(longPhrase);
    await user.click(screen.getByRole('button', { name: 'Salvar senha' }));

    await waitFor(() => {
      expect(requests).toHaveLength(1);
    });
    await expect(requests[0]?.json()).resolves.toEqual({ newPassword: longPhrase });
  });

  it.each([
    ['14 characters', 'catorze letras', 'catorze letras', 'Nova senha', 'A senha precisa ter pelo menos 15 caracteres.'],
    ['73 bytes', 'é'.repeat(37), 'é'.repeat(37), 'Nova senha', 'Essa senha é longa demais.'],
    ['two different phrases', longPhrase, `${longPhrase}!`, 'Repita a nova senha', 'As senhas não são iguais.'],
  ])('refuses %s before any request, on the field that failed', async (_case, password, confirmation, label, message) => {
    const user = userEvent.setup();
    const requests = recordRequests(sessionPaths.password);
    await signInAsBruno(user, '/academia');

    await submit(user, password, confirmation);

    const field = screen.getByLabelText(label);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(new RegExp(message.replace('.', '\\.')));
    expect(field).toHaveFocus();
    expect(requests).toHaveLength(0);
  });

  it('says «Escolha outra senha…» on a 422, keeping the fields', async () => {
    const user = userEvent.setup();
    server.use(http.post(sessionPaths.password, () => fixtureResponse(passwordWeak)));
    await signInAsBruno(user, '/academia');

    await submit(user, longPhrase);

    expect(await screen.findByText('Escolha outra senha: esta não pode ser usada.')).toHaveAttribute('role', 'alert');
    expect(newPasswordField()).toHaveValue(longPhrase);
    expect(screen.queryByText(passwordWeak.body.error)).not.toBeInTheDocument();
  });

  it('goes on to voltar once the password is saved', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = await signInAsBruno(user, '/academia?courses=empty');

    await submit(user, longPhrase);

    expect(await screen.findByRole('heading', { level: 1, name: 'Academia OG' })).toHaveFocus();
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
    for (const mutation of queryClient.getMutationCache().getAll()) {
      expect(JSON.stringify(mutation.state)).not.toContain(longPhrase);
    }
  });

  it('sends any page here when an API call answers 403 password-change-required', async () => {
    const ana = findMockAccount(anaId);
    const { router } = renderRoute('/academia');

    if (ana !== undefined) {
      ana.mustChangePassword = true;
    }

    expect(await screen.findByRole('heading', { level: 1, name: 'Trocar senha' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/trocar-senha');
    expect(router.state.location.search).toBe('?voltar=%2Facademia');
  });

  it('offers «Sair», which leaves for /entrar', async () => {
    const user = userEvent.setup();
    const { router } = await signInAsBruno(user, '/academia');

    await user.click(within(screen.getByRole('main')).getByRole('button', { name: 'Sair' }));

    expect(await screen.findByText('Você saiu da sua conta.')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/entrar');
  });
});
