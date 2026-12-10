import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http } from 'msw';
import { describe, expect, it } from 'vitest';

import rateLimited from '../../../contracts/profile/v1/rate-limited.json';
import unavailable from '../../../contracts/profile/v1/unavailable.json';
import { mockWrongCurrentPassword } from '../../mocks/profileHandlers';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { profilePaths } from './api/profileApi';

type User = ReturnType<typeof userEvent.setup>;

function tile(name: string): HTMLElement {
  return screen.getByRole('region', { name });
}

async function openProfile(session: 'signedIn' | 'admin' = 'signedIn') {
  renderRoute('/perfil', { session });
  await screen.findByLabelText('Apelido');
}

async function fillPassword(user: User, current: string, next: string, confirmation = next) {
  const senha = tile('Senha');
  if (current !== '') {
    await user.type(within(senha).getByLabelText('Senha atual'), current);
  }
  await user.type(within(senha).getByLabelText('Nova senha'), next);
  await user.type(within(senha).getByLabelText('Repita a nova senha'), confirmation);
  await user.click(within(senha).getByRole('button', { name: 'Trocar senha' }));
}

describe('the profile page', () => {
  it('opens from the avatar, marked current, with the profile filled in', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    const avatar = await screen.findByRole('link', { name: 'Perfil' });
    expect(avatar).toHaveTextContent('AS');
    await user.click(avatar);

    expect(await screen.findByRole('heading', { level: 1, name: 'Perfil' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveAttribute('aria-current', 'page');
    expect(within(tile('Nome e apelido')).getByLabelText('Nome · só membros veem')).toHaveValue('Ana Souza');
    expect(within(tile('Nome e apelido')).getByLabelText('Apelido')).toHaveValue('aninha');
    expect(within(tile('Pronome')).getByRole('radio', { name: 'Ela' })).toBeChecked();
    expect(document.title).toBe('Perfil · OGLAB');
  });

  it('saves the name and nickname, and refuses a taken nickname next to the field', async () => {
    const user = userEvent.setup();
    await openProfile();
    const identity = tile('Nome e apelido');
    const nickname = within(identity).getByLabelText('Apelido');

    expect(nickname).toHaveAccessibleDescription(/^Seu @apelido é público\./);
    await user.clear(nickname);
    await user.type(nickname, 'bruno');
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));

    expect(await within(identity).findByText('Esse @apelido já está em uso.')).toBeInTheDocument();
    expect(nickname).toHaveFocus();

    await user.clear(nickname);
    await user.type(nickname, 'ana.cultiva');
    const name = within(identity).getByLabelText('Nome · só membros veem');
    await user.clear(name);
    await user.type(name, 'Ana Lima');
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));

    expect(await within(identity).findByText('Nome e apelido salvos.')).toBeInTheDocument();
    // The avatar follows the saved name.
    expect(screen.getByRole('link', { name: 'Perfil' })).toHaveTextContent('AL');
  });

  it('checks the name and nickname before any request', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(profilePaths.identity);
    await openProfile();
    const identity = tile('Nome e apelido');

    await user.clear(within(identity).getByLabelText('Nome · só membros veem'));
    await user.clear(within(identity).getByLabelText('Apelido'));
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));

    expect(within(identity).getByLabelText('Nome · só membros veem')).toHaveFocus();
    expect(within(identity).getByLabelText('Nome · só membros veem')).toHaveAccessibleDescription('Escreva seu nome.');
    expect(within(identity).getByLabelText('Apelido')).toHaveAccessibleDescription(/Escolha um @apelido\.$/);
    expect(requests).toHaveLength(0);
  });

  it('previews the greeting by pronoun and saves it', async () => {
    const user = userEvent.setup();
    await openProfile();
    const pronoun = tile('Pronome');

    expect(within(pronoun).getByText('No início: «Seja bem-vinda, Ana!»')).toBeInTheDocument();
    await user.click(within(pronoun).getByRole('radio', { name: 'Elu' }));
    expect(within(pronoun).getByText('No início: «Seja bem-vinde, Ana!»')).toBeInTheDocument();
    await user.click(within(pronoun).getByRole('button', { name: 'Salvar' }));

    expect(await within(pronoun).findByText('Pronome salvo.')).toBeInTheDocument();
  });

  it('shows a failed pronoun save in its tile', async () => {
    const user = userEvent.setup();
    server.use(http.put(profilePaths.pronoun, () => fixtureResponse(rateLimited)));
    await openProfile();
    const pronoun = tile('Pronome');

    await user.click(within(pronoun).getByRole('radio', { name: 'Ele' }));
    await user.click(within(pronoun).getByRole('button', { name: 'Salvar' }));

    expect(
      await within(pronoun).findByText('Muitas tentativas seguidas. Aguarde um minuto e tente de novo.'),
    ).toBeInTheDocument();
  });

  it('shows the password rule as a live checklist', async () => {
    const user = userEvent.setup();
    await openProfile();
    const senha = tile('Senha');
    const checklist = within(senha).getByRole('list', { name: 'A senha precisa ter' });

    expect(within(checklist).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '○8 caracteres ou mais, falta',
      '○Uma letra maiúscula, falta',
      '○Uma letra minúscula, falta',
      '○Um número, falta',
      '○Um caractere especial, falta',
    ]);
    await user.type(within(senha).getByLabelText('Nova senha'), 'Ab1');
    expect(within(checklist).getByText('Uma letra maiúscula')).toHaveTextContent('Uma letra maiúscula, cumprido');
    expect(within(checklist).getByText('8 caracteres ou mais')).toHaveTextContent('8 caracteres ou mais, falta');
  });

  it('refuses a weak or mismatched new password before any request', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(profilePaths.password);
    await openProfile();

    await fillPassword(user, 'Atual#123', 'semmaiuscula1!');
    const next = within(tile('Senha')).getByLabelText('Nova senha');
    expect(next).toHaveFocus();
    expect(next).toHaveAccessibleDescription('A senha precisa ter: A senha precisa ter uma letra maiúscula.');

    expect(requests).toHaveLength(0);
  });

  it('says the current password is wrong, next to its field', async () => {
    const user = userEvent.setup();
    await openProfile();

    await fillPassword(user, mockWrongCurrentPassword, 'Nova#Senha1');

    const current = within(tile('Senha')).getByLabelText('Senha atual');
    await waitFor(() => {
      expect(current).toHaveAccessibleDescription('Senha atual incorreta.');
    });
    expect(current).toHaveFocus();
  });

  it('says a password the server refuses cannot be used', async () => {
    const user = userEvent.setup();
    await openProfile();

    await fillPassword(user, 'Atual#123', 'Oglab#2026');

    const next = within(tile('Senha')).getByLabelText('Nova senha');
    await waitFor(() => {
      expect(next).toHaveAccessibleDescription(/Escolha outra senha: esta não pode ser usada\./);
    });
    expect(next).toHaveFocus();
  });

  it('changes the password, clears the form and says so', async () => {
    const user = userEvent.setup();
    const requests = recordRequests(profilePaths.password);
    await openProfile();

    await fillPassword(user, 'Atual#123', 'Nova#Senha1');

    expect(await within(tile('Senha')).findByText('Senha trocada.')).toBeInTheDocument();
    expect(within(tile('Senha')).getByLabelText('Nova senha')).toHaveValue('');
    await expect(requests[0]?.json()).resolves.toEqual({ currentPassword: 'Atual#123', newPassword: 'Nova#Senha1' });
  });

  it('links to «Esqueci minha senha»', async () => {
    await openProfile();

    expect(within(tile('Senha')).getByRole('link', { name: 'Esqueci minha senha' })).toHaveAttribute(
      'href',
      '/esqueci-senha',
    );
  });

  it('shows a failed reading with «Tentar novamente»', async () => {
    const user = userEvent.setup();
    server.use(http.get(profilePaths.profile, () => fixtureResponse(unavailable), { once: true }));
    renderRoute('/perfil');

    expect(await screen.findByText('Não foi possível carregar seu perfil.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByLabelText('Apelido')).toBeInTheDocument();
  });
});
