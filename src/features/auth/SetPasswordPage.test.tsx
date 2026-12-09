import { screen, waitFor } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import { createAccount } from '../../mocks/adminStore';
import { anaId, findMockAccount } from '../../mocks/mockDirectory';
import { type MockLinkType, sendMockLink } from '../../mocks/mockMailbox';
import { isLiveMockAccessToken, issueMockSession, sessionHandlers } from '../../mocks/sessionHandlers';
import { gate, recordRequests } from '../../test/authMocks';
import { expectFocusedPageTitle } from '../../test/pageTitle';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { createTestAuthClient } from '../../test/testAuthClient';
import { sessionPaths } from './authClient';
import { readEmailLink } from './emailLink';

const longPhrase = 'uma frase longa que é só minha';

/** A link the mock mailbox issued to Ana (recovery) or to a newly invited Elisa (invite). */
function issueLink(type: MockLinkType) {
  if (type === 'recovery') {
    const ana = findMockAccount(anaId);
    if (ana === undefined) {
      throw new Error('Ana is missing from the mock directory');
    }
    return { ...sendMockLink(ana, 'recovery'), accountId: anaId };
  }

  const created = createAccount('elisa.prado@example.com', 'Elisa Prado', []);
  if (!created.ok) {
    throw new Error('Elisa could not be invited');
  }
  // `createAccount` sent the invite; issue a fresh one to read its path.
  const elisa = findMockAccount(created.value.account.id);
  if (elisa === undefined) {
    throw new Error('Elisa is missing from the mock directory');
  }
  return { ...sendMockLink(elisa, 'invite'), accountId: elisa.id };
}

function openLink(path: string) {
  const user = userEvent.setup();
  const rendered = renderRoute(path, { authClient: createTestAuthClient() });
  return { ...rendered, user };
}

async function setPassword(user: UserEvent, password = longPhrase) {
  await user.type(await screen.findByLabelText('Nova senha'), password);
  await user.type(screen.getByLabelText('Repita a nova senha'), password);
  await user.click(screen.getByRole('button', { name: 'Salvar senha' }));
}

describe('/definir-senha: an invite', () => {
  it('strips the token from the address, verifies only on «Continuar», then sets the password and goes home', async () => {
    const link = issueLink('invite');
    const verifications = recordRequests(sessionPaths.emailLink);
    const { user, router } = openLink(link.path);

    const title = await expectFocusedPageTitle('Criar sua senha');
    expect(title).toHaveAccessibleDescription('Você recebeu um convite para a OGLAB. Continue para criar a senha da sua conta.');
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
    expect(router.state.location.pathname).toBe('/definir-senha');
    expect(JSON.stringify(router.state.location)).not.toContain(link.tokenHash);
    expect(document.body.innerHTML).not.toContain(link.tokenHash);
    expect(verifications).toHaveLength(0);
    await waitFor(() => {
      expect(document.title).toBe('Definir senha · OGLAB');
    });

    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    const formTitle = await expectFocusedPageTitle('Criar sua senha');
    expect(formTitle).toHaveAccessibleDescription(
      'Crie a senha que você vai usar para entrar na OGLAB. Conta: elisa.prado@example.com',
    );
    await expect(verifications[0]?.json()).resolves.toEqual({ tokenHash: link.tokenHash, type: 'invite' });
    expect(screen.getByDisplayValue('elisa.prado@example.com')).toHaveAttribute('autocomplete', 'username');

    await setPassword(user);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Olá, Elisa Prado!' })).toBeInTheDocument();
    expect(findMockAccount(link.accountId)?.mustChangePassword).toBe(false);
  });

  it('keeps the password rule of the forced change', async () => {
    const { user } = openLink(issueLink('invite').path);

    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    await setPassword(user, 'curta demais');

    expect(screen.getByLabelText('Nova senha')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('heading', { level: 1, name: 'Criar sua senha' })).toBeInTheDocument();
  });
});

describe('/definir-senha: a recovery', () => {
  it('ends the other sessions, says so, and lets the person set a new password', async () => {
    const other = issueMockSession(anaId);
    const link = issueLink('recovery');
    const { user, router } = openLink(link.path);

    const title = await expectFocusedPageTitle('Criar uma nova senha');
    expect(title).toHaveAccessibleDescription('Continue para criar uma nova senha para a sua conta.');
    await user.click(screen.getByRole('button', { name: 'Continuar' }));

    const formTitle = await expectFocusedPageTitle('Criar uma nova senha');
    expect(formTitle).toHaveAccessibleDescription(
      'Crie uma nova senha. As outras sessões abertas da sua conta foram encerradas. Conta: ana.souza@example.com',
    );
    expect(isLiveMockAccessToken(other)).toBe(false);

    await setPassword(user);

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
    });
  });

  it('reads «Verificando…» while the link is checked, and sends it once', async () => {
    const held = gate();
    const verifications = recordRequests(sessionPaths.emailLink);
    server.use(
      http.post(sessionPaths.emailLink, async () => {
        await held.opened;
      }),
    );
    const { user } = openLink(issueLink('recovery').path);

    await user.click(await screen.findByRole('button', { name: 'Continuar' }));
    const pending = await screen.findByRole('button', { name: 'Verificando…' });
    await user.click(pending);

    expect(screen.getAllByRole('status').some((status) => status.textContent === 'Verificando…')).toBe(true);
    held.open();
    expect(await screen.findByLabelText('Nova senha')).toBeInTheDocument();
    expect(verifications).toHaveLength(1);
  });

  it.each([
    ['rate-limited', 'Muitas tentativas. Aguarde alguns minutos e tente de novo.'],
    ['unavailable', 'Não foi possível verificar o link agora. Tente de novo em instantes.'],
    ['forbidden', 'Não foi possível verificar o link agora. Tente de novo em instantes.'],
  ] as const)('says what failed in the %s scenario and keeps «Continuar» for another try', async (scenario, message) => {
    server.use(...sessionHandlers('default', { emailLink: scenario }));
    const { user } = openLink(issueLink('recovery').path);

    await user.click(await screen.findByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText(message)).toHaveAttribute('role', 'alert');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
  });
});

describe('/definir-senha: a dead link', () => {
  it.each([
    ['no token at all', '/definir-senha'],
    ['another type', '/definir-senha?token_hash=abc&type=signup'],
    ['a malformed token', '/definir-senha?token_hash=a%20b&type=invite'],
  ])('shows the invalid link with %s, sending nothing', async (_case, path) => {
    const verifications = recordRequests(sessionPaths.emailLink);
    const { router } = openLink(path);

    const title = await expectFocusedPageTitle('Link inválido ou expirado');
    expect(title).toHaveAccessibleDescription(
      'Este link não vale mais. Os links dos e-mails expiram e só podem ser usados uma vez. Peça um novo link, que chega no mesmo e-mail.',
    );
    expect(screen.getByRole('link', { name: 'Pedir um novo link' })).toHaveAttribute('href', '/esqueci-senha');
    expect(screen.getByRole('link', { name: 'Voltar para o login' })).toHaveAttribute('href', '/entrar');
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
    expect(verifications).toHaveLength(0);
  });

  it('renders the page with a trailing slash too, which hosting therefore never caches either', async () => {
    const link = issueLink('recovery');
    const { router } = openLink(link.path.replace('/definir-senha?', '/definir-senha/?'));

    expect(await screen.findByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    await waitFor(() => {
      expect(router.state.location.search).toBe('');
    });
  });

  it.each(['/DEFINIR-SENHA', '/Definir-Senha'])('renders nothing of the page at %s, whose headers hosting does not pin', async (path) => {
    const verifications = recordRequests(sessionPaths.emailLink);
    renderRoute(`${path}?token_hash=abc&type=invite`);

    await expectFocusedPageTitle('Página não encontrada');
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
    expect(verifications).toHaveLength(0);
  });

  it('leads to «Esqueci minha senha» in a new document, which carries that page’s own CSP', async () => {
    openLink('/definir-senha');

    const link = await screen.findByRole('link', { name: 'Pedir um novo link' });
    let documentNavigation: boolean | undefined;
    const lastListener = (event: MouseEvent) => {
      documentNavigation = !event.defaultPrevented;
      event.preventDefault();
    };

    window.addEventListener('click', lastListener);
    await userEvent.setup().click(link);
    window.removeEventListener('click', lastListener);

    expect(documentNavigation).toBe(true);
  });

  it('shows the same page for a link used already, after «Continuar»', async () => {
    const link = issueLink('recovery');
    await createTestAuthClient().verifyEmailLink(link.tokenHash, link.type);
    const { user } = openLink(link.path);

    await user.click(await screen.findByRole('button', { name: 'Continuar' }));

    await expectFocusedPageTitle('Link inválido ou expirado');
  });

  it('sends a person whose pending change outlived a reload to /trocar-senha', async () => {
    const link = issueLink('recovery');
    const client = createTestAuthClient();
    await client.verifyEmailLink(link.tokenHash, link.type);
    const user = userEvent.setup();
    const { router } = renderRoute('/definir-senha', { authClient: client });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/trocar-senha');
    });
    await user.click(await screen.findByRole('button', { name: 'Sair' }));
  });
});

describe('readEmailLink', () => {
  it.each([
    ['?token_hash=abc_DEF-1&type=invite', { tokenHash: 'abc_DEF-1', type: 'invite' }],
    ['?type=recovery&token_hash=abc', { tokenHash: 'abc', type: 'recovery' }],
    ['', null],
    ['?token_hash=abc', null],
    ['?token_hash=abc&type=magiclink', null],
    ['?token_hash=abc&token_hash=def&type=invite', null],
    ['?token_hash=abc&type=invite&type=recovery', null],
    [`?token_hash=${'a'.repeat(257)}&type=invite`, null],
    ['?token_hash=&type=invite', null],
  ])('reads %j as %j', (search, expected) => {
    expect(readEmailLink(search)).toEqual(expected);
  });
});
