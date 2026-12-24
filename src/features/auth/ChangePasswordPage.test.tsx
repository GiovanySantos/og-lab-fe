import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import codeRequired from '../../../contracts/second-factor/v1/code-required.json';
import passwordWeak from '../../../contracts/session/v1/password.weak.json';
import unavailable from '../../../contracts/session/v1/unavailable.json';
import { anaId, findMockAccount } from '../../mocks/mockDirectory';
import { resetMockSecondFactor } from '../../mocks/secondFactorStore';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { renderAcademiaRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from './authClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';

const longPhrase = 'Uma frase longa que é só minha 2!';

function newPasswordField() {
  return screen.getByLabelText('Nova senha');
}

function confirmationField() {
  return screen.getByLabelText('Repita a nova senha');
}

/** Bruno signs in with his temporary password, starting from `path`. */
async function signInAsBruno(user: UserEvent, path: string) {
  const rendered = renderAcademiaRoute(path, { authClient: createTestAuthClient() });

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
    const title = await expectFocusedPageTitle('Trocar senha');
    expect(title).toHaveAccessibleDescription(
      'Crie uma senha sua para continuar. Conta: bruno.lima@example.com',
    );
    expect(screen.getByText('Precisa de ajuda? Fale com a equipe OGLAB.')).toBeInTheDocument();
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
    // The account, for the password manager: in the same form, read-only and hidden.
    const username = newPasswordField().closest('form')?.querySelector('input[autocomplete="username"]');
    expect(username).toHaveValue('bruno.lima@example.com');
    expect(username).toHaveAttribute('readonly');
    expect(username).not.toBeVisible();
    expect(newPasswordField()).toHaveAccessibleDescription(
      'Pelo menos 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.',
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
    ['7 characters', 'Sete7!x', 'Sete7!x', 'Nova senha', 'A senha precisa ter pelo menos 8 caracteres.'],
    [
      '73 bytes',
      `Aa1!${'é'.repeat(35)}`,
      `Aa1!${'é'.repeat(35)}`,
      'Nova senha',
      'Essa senha é longa demais. O limite é de 72 caracteres; letras com acento e emojis contam como mais de um.',
    ],
    ['two different phrases', longPhrase, `${longPhrase}!`, 'Repita a nova senha', 'As senhas não são iguais.'],
  ])('refuses %s before any request, on the field that failed', async (_case, password, confirmation, label, message) => {
    const user = userEvent.setup();
    const requests = recordRequests(sessionPaths.password);
    await signInAsBruno(user, '/academia');

    await submit(user, password, confirmation);

    const field = screen.getByLabelText(label);
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAccessibleDescription(new RegExp(message.replaceAll('.', '\\.')));
    expect(field).toHaveFocus();
    expect(requests).toHaveLength(0);
  });

  it('says «Escolha outra senha…» on a 422, keeping the fields', async () => {
    const user = userEvent.setup();
    server.use(http.post(sessionPaths.password, () => fixtureResponse(passwordWeak)));
    await signInAsBruno(user, '/academia');

    await submit(user, longPhrase);

    expect(
      await screen.findByText('Escolha outra senha: esta não pode ser usada. Evite senhas comuns, seu nome ou seu e-mail.'),
    ).toHaveAttribute('role', 'alert');
    expect(newPasswordField()).toHaveValue(longPhrase);
    expect(screen.queryByText(passwordWeak.body.error)).not.toBeInTheDocument();
  });

  it('goes on to voltar once the password is saved', async () => {
    const user = userEvent.setup();
    const { router, queryClient } = await signInAsBruno(user, '/academia?courses=empty');

    await submit(user, longPhrase);

    const title = await screen.findByRole('heading', { level: 1, name: 'Academia OG' });
    await waitFor(() => {
      expect(title).toHaveFocus();
    });
    expect(router.state.location.pathname).toBe('/academia');
    expect(router.state.location.search).toBe('?courses=empty');
    for (const mutation of queryClient.getMutationCache().getAll()) {
      expect(JSON.stringify(mutation.state)).not.toContain(longPhrase);
    }
  });

  it('sends any page here when an API call answers 403 password-change-required', async () => {
    const ana = findMockAccount(anaId);
    const { router } = renderAcademiaRoute('/academia');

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

  it('says in an alert panel, with no button of its own, when «Sair» is not confirmed', async () => {
    const user = userEvent.setup();
    server.use(http.post(sessionPaths.logout, () => fixtureResponse(unavailable)));
    const { router } = await signInAsBruno(user, '/academia');
    const main = screen.getByRole('main');
    const signOut = within(main).getByRole('button', { name: 'Sair' });

    await user.click(signOut);

    const message = await within(main).findByText('Não foi possível sair agora. Verifique a conexão e tente de novo.');
    expect(message).toHaveAttribute('role', 'alert');
    expect(within(main).queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
    expect(signOut).toHaveTextContent('Sair');
    expect(signOut).toHaveFocus();
    expect(router.state.location.pathname).toBe('/trocar-senha');
  });
});

describe('/trocar-senha for an admin with a device (second factor v1)', () => {
  it('asks for the code, then saves the same password', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(sessionPaths.password);
    const { router } = await signInAsBruno(user, '/perfil');
    // A device registered meanwhile: this session has not confirmed a code.
    resetMockSecondFactor('on');
    server.use(http.post(sessionPaths.password, () => fixtureResponse(codeRequired), { once: true }));

    await submit(user, longPhrase);

    expect(await screen.findByText('Confirme que é você com o código do app autenticador para salvar a nova senha.')).toBeInTheDocument();
    await user.type(await screen.findByRole('textbox', { name: 'Código de 6 dígitos' }), '123456');
    await user.click(screen.getByRole('button', { name: 'Confirmar' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/perfil');
    });
    // The first answer came from the `once` handler above; the mock saw only the one sent again.
    expect(requests).toHaveLength(1);
    await expect(requests[0]?.json()).resolves.toEqual({ newPassword: longPhrase });
  });
});
