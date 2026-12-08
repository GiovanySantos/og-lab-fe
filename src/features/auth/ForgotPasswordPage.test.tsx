import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { mockMails } from '../../mocks/mockMailbox';
import { sessionHandlers } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from './authClient';

const sentText =
  'Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha. Confira a caixa de entrada e o spam. O link vale por pouco tempo e só uma vez.';

async function openForgot() {
  const user = userEvent.setup();
  const rendered = renderRoute('/esqueci-senha', { authClient: createTestAuthClient() });
  await expectFocusedPageTitle('Esqueci minha senha');
  return { ...rendered, user };
}

const emailField = () => screen.getByRole('textbox', { name: 'E-mail' });

describe('/esqueci-senha', () => {
  it('opens from the sign-in page, whose «Esqueci minha senha» link leads here', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/entrar', { authClient: createTestAuthClient() });

    await user.click(await screen.findByRole('link', { name: 'Esqueci minha senha' }));

    expect(router.state.location.pathname).toBe('/esqueci-senha');
    const title = await expectFocusedPageTitle('Esqueci minha senha');
    expect(title).toHaveAccessibleDescription(
      'Informe o e-mail da sua conta. Enviaremos um link para você criar uma nova senha.',
    );
    await waitFor(() => {
      expect(document.title).toBe('Esqueci minha senha · OGLAB');
    });
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  it('sends the trimmed e-mail and says the same thing whether or not the account exists', async () => {
    const { user } = await openForgot();
    const requests = recordRequests(sessionPaths.passwordRecovery);

    await user.type(emailField(), '  ana.souza@example.com ');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    const title = await expectFocusedPageTitle('Esqueci minha senha');
    await waitFor(() => {
      expect(title).toHaveAccessibleDescription(sentText);
    });
    await expect(requests[0]?.json()).resolves.toEqual({ email: 'ana.souza@example.com' });
    expect(mockMails().map(({ to, type }) => ({ to, type }))).toEqual([{ to: 'ana.souza@example.com', type: 'recovery' }]);

    // Another e-mail, unknown this time: the very same words, and no e-mail goes out.
    await user.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));
    await user.type(emailField(), 'ninguem@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByText(sentText)).toBeInTheDocument();
    expect(mockMails()).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/entrar');
  });

  it.each([
    ['', 'Informe seu e-mail.'],
    ['ana.souza', 'Informe o e-mail no formato nome@exemplo.com.'],
  ])('checks «%s» on the page, focusing the field, with no request', async (typed, message) => {
    const { user } = await openForgot();
    const requests = recordRequests(sessionPaths.passwordRecovery);

    if (typed !== '') {
      await user.type(emailField(), typed);
    }
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(emailField()).toHaveFocus();
    expect(emailField()).toHaveAccessibleDescription(message);
    expect(emailField()).toHaveAttribute('aria-invalid', 'true');
    expect(requests).toHaveLength(0);
  });

  it.each([
    ['rate-limited', 'Muitos pedidos seguidos. Aguarde alguns minutos e tente de novo.'],
    ['unavailable', 'Não foi possível enviar o link agora. Tente de novo em instantes.'],
    ['forbidden', 'Não foi possível enviar o link agora. Tente de novo em instantes.'],
    ['invalid-input', 'Confira o e-mail digitado.'],
  ] as const)('says what failed in the %s scenario and keeps the form', async (scenario, message) => {
    server.use(...sessionHandlers('default', { recovery: scenario }));
    const { user } = await openForgot();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByText(message)).toHaveAttribute('role', 'alert');
    expect(emailField()).toHaveValue('ana.souza@example.com');
  });

  it('reads «Enviando…» while the request runs, and sends it once however often it is pressed', async () => {
    const held = gate();
    const requests = recordRequests(sessionPaths.passwordRecovery);
    server.use(
      http.post(sessionPaths.passwordRecovery, async () => {
        await held.opened;
      }),
    );
    const { user } = await openForgot();

    await user.type(emailField(), 'ana.souza@example.com{Enter}');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('button', { name: 'Enviando…' })).toBeInTheDocument();
    expect(screen.getAllByRole('status').some((status) => status.textContent === 'Enviando…')).toBe(true);
    held.open();
    expect(await screen.findByText(sentText)).toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it('opens for a person who is signed in too, without leaving the page', async () => {
    const { router } = renderRoute('/esqueci-senha');

    await expectFocusedPageTitle('Esqueci minha senha');
    expect(router.state.location.pathname).toBe('/esqueci-senha');
  });
});
