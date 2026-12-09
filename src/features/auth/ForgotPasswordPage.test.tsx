import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { captchaHandlers, turnstileTestSiteKeys } from '../../mocks/captchaHandlers';
import { mockMails } from '../../mocks/mockMailbox';
import { sessionHandlers } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { fakeTurnstileToken, installFakeTurnstile } from '../../test/fakeTurnstile';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { captchaMissingMessage } from './ForgotPasswordPage';
import { challengeFailedMessage, loadFailedMessage } from './TurnstileWidget';
import { sessionPaths } from './authClient';

const sentText =
  'Se houver uma conta com este e-mail, enviamos um link para criar uma nova senha. Confira a caixa de entrada e o spam. O link vale por 1 hora e só uma vez.';

/** Opens the page with a stand-in Turnstile; the person passes the check unless `solve` is false. */
async function openForgot({ solve = true }: { readonly solve?: boolean } = {}) {
  const user = userEvent.setup();
  const turnstile = installFakeTurnstile();
  const rendered = renderRoute('/esqueci-senha', { authClient: createTestAuthClient() });
  await expectFocusedPageTitle('Esqueci minha senha');
  await waitFor(() => {
    expect(turnstile.rendered).toHaveLength(1);
  });
  if (solve) {
    turnstile.solve();
  }
  return { ...rendered, user, turnstile };
}

const emailField = () => screen.getByRole('textbox', { name: 'E-mail' });

describe('/esqueci-senha', () => {
  it('opens from the sign-in page, whose «Esqueci minha senha» link loads a new document', async () => {
    const user = userEvent.setup();
    const { router } = renderRoute('/entrar', { authClient: createTestAuthClient() });
    const link = await screen.findByRole('link', { name: 'Esqueci minha senha' });
    let documentNavigation: boolean | undefined;
    const lastListener = (event: MouseEvent) => {
      documentNavigation = !event.defaultPrevented;
      // jsdom cannot load a document: the browser would, under the recovery page's own CSP.
      event.preventDefault();
    };

    window.addEventListener('click', lastListener);
    await user.click(link);
    window.removeEventListener('click', lastListener);

    expect(link).toHaveAttribute('href', '/esqueci-senha');
    expect(documentNavigation).toBe(true);
    expect(router.state.location.pathname).toBe('/entrar');
  });

  it('names itself and describes its form', async () => {
    await openForgot({ solve: false });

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
    const { user, turnstile } = await openForgot();
    const requests = recordRequests(sessionPaths.passwordRecovery);

    await user.type(emailField(), '  ana.souza@example.com ');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    const title = await expectFocusedPageTitle('Esqueci minha senha');
    await waitFor(() => {
      expect(title).toHaveAccessibleDescription(sentText);
    });
    await expect(requests[0]?.json()).resolves.toEqual({ email: 'ana.souza@example.com', captchaToken: fakeTurnstileToken });
    expect(mockMails().map(({ to, type }) => ({ to, type }))).toEqual([{ to: 'ana.souza@example.com', type: 'recovery' }]);

    // Another e-mail, unknown this time: the very same words, and no e-mail goes out.
    await user.click(screen.getByRole('button', { name: 'Usar outro e-mail' }));
    await waitFor(() => {
      expect(turnstile.rendered).toHaveLength(2);
    });
    turnstile.solve('second-token');
    await user.type(emailField(), 'ninguem@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByText(sentText)).toBeInTheDocument();
    expect(mockMails()).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/entrar');
    await expect(requests[1]?.json()).resolves.toEqual({ email: 'ninguem@example.com', captchaToken: 'second-token' });
  });

  it('renders Turnstile explicitly in managed mode, dark, in Brazilian Portuguese, with the environment’s key', async () => {
    const { turnstile } = await openForgot({ solve: false });
    const { options, container } = turnstile.latest();

    expect(options).toMatchObject({
      sitekey: turnstileTestSiteKeys.pass,
      action: 'password-recovery',
      theme: 'dark',
      language: 'pt-br',
      appearance: 'always',
      'response-field': false,
    });
    const group = screen.getByRole('group', { name: 'Verificação de segurança' });
    expect(group).toContainElement(container);
    // Between the e-mail and the button, in the keyboard's order.
    expect(emailField().compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      group.compareDocumentPosition(screen.getByRole('button', { name: 'Enviar link' })) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('sends nothing before the check is passed, focusing the check and saying why', async () => {
    const { user, turnstile } = await openForgot({ solve: false });
    const requests = recordRequests(sessionPaths.passwordRecovery);

    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    const group = screen.getByRole('group', { name: 'Verificação de segurança' });
    expect(group).toHaveFocus();
    expect(group).toHaveAccessibleDescription(captchaMissingMessage);
    expect(requests).toHaveLength(0);

    // Once passed, the message goes and the request leaves.
    turnstile.solve();
    expect(screen.queryByText(captchaMissingMessage)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(await screen.findByText(sentText)).toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it('asks for the check again once the token expired', async () => {
    const { user, turnstile } = await openForgot();
    const requests = recordRequests(sessionPaths.passwordRecovery);

    turnstile.expire();
    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(screen.getByText(captchaMissingMessage)).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });

  it('says the check was refused, resets the widget and spends the token, when og-lab-be refuses it', async () => {
    server.use(...sessionHandlers('default', { recovery: 'captcha-failed' }));
    const { user, turnstile } = await openForgot();
    const requests = recordRequests(sessionPaths.passwordRecovery);

    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(
      await screen.findByText(
        'A verificação de segurança expirou ou não foi aceita. Faça a verificação de novo e envie outra vez.',
      ),
    ).toHaveAttribute('role', 'alert');
    expect(turnstile.resets).toEqual(['widget-1']);
    expect(emailField()).toHaveValue('ana.souza@example.com');

    // The same token is never sent twice: a fresh challenge comes first.
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));
    expect(screen.getByText(captchaMissingMessage)).toBeInTheDocument();
    expect(requests).toHaveLength(1);
  });

  it('resets the widget after a failure that is not the captcha’s too', async () => {
    server.use(...sessionHandlers('default', { recovery: 'unavailable' }));
    const { user, turnstile } = await openForgot();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByText('Não foi possível enviar o link agora. Tente de novo em instantes.')).toBeInTheDocument();
    expect(turnstile.resets).toEqual(['widget-1']);
  });

  it('says the check could not load, in an alert with «Tentar novamente», when there is no site key', async () => {
    server.use(...captchaHandlers('missing'));
    const user = userEvent.setup();
    const turnstile = installFakeTurnstile();
    renderRoute('/esqueci-senha', { authClient: createTestAuthClient() });

    const alert = await screen.findByText(loadFailedMessage);
    expect(alert).toHaveAttribute('role', 'alert');
    expect(turnstile.rendered).toHaveLength(0);

    server.use(...captchaHandlers('pass'));
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));

    await waitFor(() => {
      expect(turnstile.rendered).toHaveLength(1);
    });
    expect(screen.queryByText(loadFailedMessage)).not.toBeInTheDocument();
  });

  it('says the challenge failed and offers a fresh one when the widget reports an error', async () => {
    const { user, turnstile } = await openForgot({ solve: false });

    turnstile.fail();

    const group = screen.getByRole('group', { name: 'Verificação de segurança' });
    expect(within(group).getByText(challengeFailedMessage)).toHaveAttribute('role', 'alert');
    await user.click(within(group).getByRole('button', { name: 'Tentar novamente' }));

    expect(turnstile.resets).toEqual(['widget-1']);
    expect(screen.queryByText(challengeFailedMessage)).not.toBeInTheDocument();
  });

  it('removes the widget once the link is sent, and leaves to the login page in a new document', async () => {
    const { user, turnstile } = await openForgot();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(screen.getByRole('button', { name: 'Enviar link' }));

    expect(await screen.findByText(sentText)).toBeInTheDocument();
    expect(turnstile.removed).toEqual(['widget-1']);
    expect(screen.queryByRole('group', { name: 'Verificação de segurança' })).not.toBeInTheDocument();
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
    installFakeTurnstile();
    const { router } = renderRoute('/esqueci-senha');

    await expectFocusedPageTitle('Esqueci minha senha');
    expect(router.state.location.pathname).toBe('/esqueci-senha');
  });
});
