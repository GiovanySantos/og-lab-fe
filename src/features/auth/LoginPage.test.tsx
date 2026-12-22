import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { errorToastText } from '../../test/errorToast';
import createDefault from '../../../contracts/session/v1/create.default.json';
import createInvalidCredentials from '../../../contracts/session/v1/create.invalid-credentials.json';
import { fixtureResponse, sessionHandlers } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from './authClient';
import { expectFocusedPageTitle } from '../../test/pageTitle';

const helpText = 'Não tem acesso? Fale com a equipe OGLAB.';
const unavailableMessage = 'Não foi possível entrar agora. Tente de novo em instantes.';
const emailFormatMessage = 'Informe o e-mail no formato nome@exemplo.com.';

async function renderLogin(path = '/entrar') {
  const rendered = renderRoute(path, { authClient: createTestAuthClient() });
  await screen.findByLabelText('E-mail');
  return rendered;
}

function emailField() {
  return screen.getByRole('textbox', { name: 'E-mail' });
}

function passwordField() {
  return screen.getByLabelText('Senha');
}

function submitButton() {
  return screen.getByRole('button', { name: /^Entra/ });
}

function rememberBox() {
  return screen.getByRole('checkbox', { name: 'Manter conectado' });
}

/** A sign-in answered once the test opens the gate, counting the requests. */
function holdSignIns(answer: () => Response) {
  const release = gate();
  const counted = { signIns: 0 };
  server.use(
    http.post(sessionPaths.create, async () => {
      counted.signIns += 1;
      await release.opened;
      return answer();
    }),
  );
  return { release, counted };
}

/** Lets `count` animation frames and then one task pass, inside `act`. */
async function afterAnimationFrames(count: number) {
  await act(async () => {
    for (let frame = 0; frame < count; frame += 1) {
      await new Promise<number>((resolve) => requestAnimationFrame(resolve));
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/**
 * The region's text at each delivery of its mutation records. Changes made in one task arrive
 * together, so emptying and rewriting the region in one task leaves a single entry.
 */
function recordTexts(region: HTMLElement) {
  const texts: string[] = [];
  const observer = new MutationObserver(() => {
    texts.push(region.textContent);
  });
  observer.observe(region, { childList: true, characterData: true, subtree: true });
  return {
    stop: () => {
      observer.disconnect();
      return texts;
    },
  };
}

/** Focus on the empty e-mail field, Enter, and the field-error alert region once it is written. */
async function showEmailAlertFromTheField(user: ReturnType<typeof userEvent.setup>) {
  const fieldAlert = screen.getByRole('alert');
  await user.click(emailField());
  await user.keyboard('{Enter}');
  await waitFor(() => {
    expect(fieldAlert).toHaveTextContent('Informe seu e-mail.');
  });
  return fieldAlert;
}

describe('LoginPage: layout and fields', () => {
  it('is a centred panel with the logo, the h1, the form and the help text, and no top bar', async () => {
    await renderLogin();
    const main = screen.getByRole('main');

    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
    expect(screen.getAllByRole('main')).toHaveLength(1);
    expect(within(main).getByText('OG LAB')).toBeInTheDocument();
    expect(within(main).getByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument();
    expect(within(main).getByText(helpText)).toHaveClass('text-green-gray');
    // «Esqueci minha senha» and the two legal texts are the page's links.
    expect(within(main).getAllByRole('link').map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Esqueci minha senha', '/esqueci-senha'],
      ['Termos de uso', '/termos'],
      ['Aviso de privacidade', '/privacidade'],
    ]);
    await waitFor(() => {
      expect(document.title).toBe('Entrar · OGLAB');
    });
  });

  it('moves focus to the h1 on arrival, then lets the keyboard go E-mail, Senha, Manter conectado, Entrar', async () => {
    const user = userEvent.setup();
    await renderLogin();

    await expectFocusedPageTitle('Entrar');

    await user.tab();
    expect(emailField()).toHaveFocus();
    await user.tab();
    expect(passwordField()).toHaveFocus();
    await user.tab();
    expect(rememberBox()).toHaveFocus();
    await user.tab();
    expect(submitButton()).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Esqueci minha senha' })).toHaveFocus();
  });

  it('offers «Manter conectado» unchecked, described by its hint (criterion 15)', async () => {
    await renderLogin();

    expect(rememberBox()).not.toBeChecked();
    expect(rememberBox()).toHaveAccessibleDescription(
      'Por até 7 dias neste navegador. Não marque em computador compartilhado.',
    );
  });

  it.each([
    ['unchecked', false],
    ['checked', true],
  ])('sends remember: %s only as the box says', async (_case, remember) => {
    const user = userEvent.setup();
    const signIns = recordRequests(sessionPaths.create);
    await renderLogin();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.type(passwordField(), 'senha');
    if (remember) {
      await user.click(screen.getByText('Manter conectado'));
    }
    await user.click(submitButton());

    await waitFor(() => {
      expect(signIns).toHaveLength(1);
    });
    await expect(signIns[0]?.json()).resolves.toEqual({ email: 'ana.souza@example.com', password: 'senha', remember });
  });

  it('declares the fields the way browsers and password managers expect', async () => {
    await renderLogin();
    const form = emailField().closest('form');

    expect(form).toHaveAttribute('method', 'post');
    expect(form).toHaveAttribute('novalidate');
    expect(emailField()).toHaveAttribute('type', 'email');
    expect(emailField()).toHaveAttribute('name', 'email');
    expect(emailField()).toHaveAttribute('autocomplete', 'username');
    expect(emailField()).toHaveAttribute('autocapitalize', 'none');
    expect(emailField()).toHaveAttribute('spellcheck', 'false');
    expect(passwordField()).toHaveAttribute('type', 'password');
    expect(passwordField()).toHaveAttribute('name', 'password');
    expect(passwordField()).toHaveAttribute('autocomplete', 'current-password');
    expect(passwordField()).not.toHaveAttribute('maxlength');
    expect(emailField()).toBeRequired();
    expect(passwordField()).toBeRequired();
    expect(submitButton()).toHaveAttribute('type', 'submit');
  });

  it('accepts pasted values, trims the e-mail and sends the password exactly as typed', async () => {
    const user = userEvent.setup();
    const tokenRequests = recordRequests(sessionPaths.create);
    await renderLogin();

    await user.click(emailField());
    await user.paste('  ana.souza@example.com ');
    await user.click(passwordField());
    await user.paste(' senha com espaços ');
    await user.click(submitButton());

    await waitFor(() => {
      expect(tokenRequests).toHaveLength(1);
    });
    for (const request of tokenRequests) {
      await expect(request.json()).resolves.toMatchObject({
        email: 'ana.souza@example.com',
        password: ' senha com espaços ',
      });
    }
  });
});

describe('LoginPage: validation', () => {
  it('checks the fields before any request and focuses the first invalid one', async () => {
    const user = userEvent.setup();
    const tokenRequests = recordRequests(sessionPaths.create);
    await renderLogin();
    const fieldAlert = screen.getByRole('alert');

    await user.click(submitButton());

    expect(emailField()).toHaveAttribute('aria-invalid', 'true');
    expect(emailField()).toHaveAccessibleDescription('Informe seu e-mail.');
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
    expect(passwordField()).toHaveAccessibleDescription('Informe sua senha.');
    expect(emailField()).toHaveFocus();
    // Moving focus to the field reads its description, so the alert region stays empty, also
    // after the frames a field-error alert waits for.
    await afterAnimationFrames(3);
    expect(fieldAlert).toBeEmptyDOMElement();

    await user.type(emailField(), 'ana@');
    await user.click(submitButton());

    expect(emailField()).toHaveAccessibleDescription(emailFormatMessage);
    expect(emailField()).toHaveFocus();

    await user.clear(emailField());
    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(submitButton());

    expect(emailField()).not.toHaveAttribute('aria-invalid');
    expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
    expect(passwordField()).toHaveFocus();
    expect(tokenRequests).toHaveLength(0);
  });

  it('announces the error in an alert region when the invalid field already has focus', async () => {
    const user = userEvent.setup();
    await renderLogin();
    // Present and empty from the first render, so writing into it is announced.
    const fieldAlert = screen.getByRole('alert');
    expect(fieldAlert).toBeEmptyDOMElement();

    await user.click(emailField());
    await user.keyboard('{Enter}');

    expect(emailField()).toHaveFocus();
    expect(emailField()).toHaveAccessibleDescription('Informe seu e-mail.');
    await waitFor(() => {
      expect(fieldAlert).toHaveTextContent('Informe seu e-mail.');
    });

    await user.type(emailField(), 'ana.souza@example.com');
    await user.click(passwordField());
    await user.keyboard('{Enter}');

    expect(passwordField()).toHaveFocus();
    await waitFor(() => {
      expect(fieldAlert).toHaveTextContent('Informe sua senha.');
    });
  });

  it('empties the alert region, then writes a repeated error in a later frame', async () => {
    const user = userEvent.setup();
    await renderLogin();
    const fieldAlert = await showEmailAlertFromTheField(user);

    const texts = recordTexts(fieldAlert);
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(fieldAlert).toHaveTextContent('Informe seu e-mail.');
    });

    // The region is seen empty before the same message comes back, so it is read again.
    expect(texts.stop()).toEqual(['', 'Informe seu e-mail.']);
  });

  it('shows no empty region between two errors written in the same task (negative control)', async () => {
    const user = userEvent.setup();
    await renderLogin();
    const fieldAlert = await showEmailAlertFromTheField(user);
    // Frames that run at once put the write in the emptying's task, as before the deferral.
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(performance.now());
      return 0;
    });

    const texts = recordTexts(fieldAlert);
    await user.keyboard('{Enter}');

    expect(fieldAlert).toHaveTextContent('Informe seu e-mail.');
    expect(texts.stop()).toEqual(['Informe seu e-mail.']);
  });

  it.each(['ana', '@example.com', 'ana@', 'ana@@example.com', 'a@b@c'])(
    'rejects %s as an e-mail',
    async (email) => {
      const user = userEvent.setup();
      await renderLogin();

      await user.type(emailField(), email);
      await user.type(passwordField(), 'senha');
      await user.click(submitButton());

      expect(emailField()).toHaveAccessibleDescription(emailFormatMessage);
    },
  );
});

describe('LoginPage: request', () => {
  it('reads «Entrando…» while pending, stays focusable, and sends one request for two submits', async () => {
    const user = userEvent.setup();
    // The sign-in answers the fixture's body; the academy mock is then asked with its token.
    const { release, counted } = holdSignIns(() => HttpResponse.json(createDefault.body));
    const { router } = await renderLogin('/entrar?voltar=%2Fendereco-inexistente');

    await user.type(emailField(), 'ana.souza@example.com');
    await user.type(passwordField(), 'senha');
    await user.click(submitButton());
    await user.keyboard('{Enter}');

    const pending = screen.getByRole('button', { name: 'Entrando…' });
    // The focused button's own name says it, so the status region stays empty.
    expect(pending).toHaveFocus();
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(pending).toBeEnabled();
    pending.focus();
    expect(pending).toHaveFocus();
    await user.click(pending);
    expect(counted.signIns).toBe(1);

    release.open();

    expect(await screen.findByRole('heading', { level: 1, name: 'Página não encontrada' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/endereco-inexistente');
    expect(counted.signIns).toBe(1);
  });

  it('says «Entrando…» in a status region when sent from a field, until the request ends', async () => {
    const user = userEvent.setup();
    const { release } = holdSignIns(() => fixtureResponse(createInvalidCredentials));
    await renderLogin();
    // Present and empty from the first render, so writing into it is announced.
    const pendingStatus = screen.getByRole('status');
    expect(pendingStatus).toBeEmptyDOMElement();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.type(passwordField(), 'senha');
    await user.keyboard('{Enter}');

    expect(await screen.findByRole('button', { name: 'Entrando…' })).not.toHaveFocus();
    expect(passwordField()).toHaveFocus();
    expect(pendingStatus).toHaveTextContent('Entrando…');

    release.open();

    expect(await screen.findByText('E-mail ou senha incorretos.')).toBeInTheDocument();
    await waitFor(() => {
      expect(errorToastText()).toBe('Não foi possível concluir. E-mail ou senha incorretos.');
    });
    expect(pendingStatus).toBeEmptyDOMElement();
  });

  it.each([
    ['invalid-credentials', 'E-mail ou senha incorretos.'],
    ['invalid-input', 'Confira o e-mail e a senha digitados.'],
    ['rate-limited', 'Muitas tentativas de entrar. Aguarde alguns minutos e tente de novo.'],
    ['forbidden', 'Não foi possível entrar agora. Tente de novo em instantes.'],
    ['unavailable', 'Não foi possível entrar agora. Tente de novo em instantes.'],
  ] as const)('shows the %s failure as «%s», keeping the fields', async (scenario, message) => {
    const user = userEvent.setup();
    server.use(...sessionHandlers(scenario));
    await renderLogin();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.type(passwordField(), 'senha errada');
    await user.click(submitButton());

    const failureAlert = await screen.findByText(message);
    expect(failureAlert).toHaveAttribute('role', 'alert');
    // One message: the field-error alert region stays empty.
    expect(screen.getAllByRole('alert').filter((alert) => alert.textContent !== '')).toEqual([
      failureAlert,
    ]);
    expect(emailField()).toHaveValue('ana.souza@example.com');
    expect(passwordField()).toHaveValue('senha errada');
    expect(screen.queryByText(createInvalidCredentials.body.error)).not.toBeInTheDocument();
    expect(submitButton()).toHaveTextContent('Entrar');
  });

  it('tries the sign-in while the browser reports offline and shows the unavailable message', async () => {
    const user = userEvent.setup();
    server.use(http.post(sessionPaths.create, () => HttpResponse.error()));
    onlineManager.setOnline(false);
    try {
      await renderLogin();

      await user.type(emailField(), 'ana.souza@example.com');
      await user.type(passwordField(), 'senha');
      await user.click(submitButton());

      expect(await screen.findByText(unavailableMessage)).toBeInTheDocument();
      expect(submitButton()).toHaveTextContent('Entrar');
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('keeps the password out of the query client after a failed sign-in', async () => {
    const user = userEvent.setup();
    server.use(...sessionHandlers('invalid-credentials'));
    const { queryClient } = await renderLogin();

    await user.type(emailField(), 'ana.souza@example.com');
    await user.type(passwordField(), 'segredo-que-fica-de-fora');
    await user.click(submitButton());
    await screen.findByText('E-mail ou senha incorretos.');

    // The loop below must not pass on an empty cache.
    expect(queryClient.getMutationCache().getAll()).toHaveLength(1);
    for (const mutation of queryClient.getMutationCache().getAll()) {
      expect(mutation.state.variables).toBeUndefined();
      expect(JSON.stringify(mutation.state)).not.toContain('segredo-que-fica-de-fora');
    }
  });
});

describe('LoginPage: notices', () => {
  it.each([
    ['expired', 'Sua sessão expirou. Entre de novo para continuar.'],
    ['loggedOut', 'Você saiu da sua conta.'],
  ] as const)('shows the %s notice right after the h1, which it describes', (startReason, notice) => {
    renderRoute('/entrar', { session: 'signedOut', startReason });

    const heading = screen.getByRole('heading', { level: 1, name: 'Entrar' });

    expect(heading.nextElementSibling).toHaveTextContent(notice);
    // Focus lands on the h1, so the notice is read with it.
    expect(heading).toHaveFocus();
    expect(heading).toHaveAccessibleDescription(notice);
  });

  it('shows no notice on a first visit', () => {
    renderRoute('/entrar', { session: 'signedOut', startReason: 'initial' });

    expect(screen.queryByText(/Sua sessão expirou|Você saiu/)).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Entrar' })).not.toHaveAttribute(
      'aria-describedby',
    );
  });
});
