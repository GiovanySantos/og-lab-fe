import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorToastText } from '../../test/errorToast';
import exportDefault from '../../../contracts/profile/v1/export.default.json';
import privacyOptedOut from '../../../contracts/profile/v1/privacy.opted-out.json';
import profileDefault from '../../../contracts/profile/v1/profile.default.json';
import tooLarge from '../../../contracts/media/v1/too-large.json';
import photoDefault from '../../../contracts/profile/v1/photo.default.json';
import photoUnusable from '../../../contracts/profile/v1/photo.unusable.json';
import rateLimited from '../../../contracts/profile/v1/rate-limited.json';
import unavailable from '../../../contracts/profile/v1/unavailable.json';
import { resetMockMedia } from '../../mocks/mediaHandlers';
import { mockWrongCurrentPassword } from '../../mocks/profileHandlers';
import { fixtureResponse } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { expectStableLayout, layoutShape, reservedTexts } from '../../test/layoutStability';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { ImageTooLargeError, UnreadableImageError, reduceImage } from '../media/reduceImage';
import { profilePaths } from './api/profileApi';

// jsdom draws no canvas: the reduction is pinned in its own test, and stands in here.
vi.mock('../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

type User = ReturnType<typeof userEvent.setup>;

function fireChange(input: HTMLInputElement) {
  fireEvent.change(input, { target: { files: [] } });
}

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
  it('opens from the account menu, with the profile filled in', async () => {
    const user = userEvent.setup();
    renderRoute('/');

    const avatar = await screen.findByRole('button', { name: 'Conta' });
    expect(avatar).toHaveTextContent('AS');
    await user.click(avatar);
    expect(avatar).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('link', { name: 'Perfil' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Perfil' })).toHaveFocus();
    expect(screen.queryByRole('link', { name: 'Perfil' })).not.toBeInTheDocument();
    expect(avatar).toHaveAttribute('aria-expanded', 'false');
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
    expect(errorToastText()).toBe('Confira o campo «Apelido». Esse @apelido já está em uso.');

    await user.clear(nickname);
    await user.type(nickname, 'ana.cultiva');
    const name = within(identity).getByLabelText('Nome · só membros veem');
    await user.clear(name);
    await user.type(name, 'Ana Lima');
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));

    expect(await within(identity).findByText('Nome e apelido salvos.')).toBeInTheDocument();
    // The avatar follows the saved name.
    expect(screen.getByRole('button', { name: 'Conta' })).toHaveTextContent('AL');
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

  it('links to the privacy notice and the terms', async () => {
    await openProfile();

    const links = within(within(tile('Senha')).getByRole('navigation', { name: 'Documentos' })).getAllByRole('link');
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Aviso de privacidade', '/privacidade'],
      ['Termos de uso', '/termos'],
    ]);
  });

  describe('the activity metrics', () => {
    const label = 'Contar minha atividade nas métricas do OG Lab';

    it('is checked until the account says no, and saying no and yes again saves each time', async () => {
      const user = userEvent.setup();
      const requests = recordRequests(profilePaths.privacy);
      await openProfile();

      const box = await within(tile('Senha')).findByRole('checkbox', { name: label });
      expect(box).toBeChecked();
      expect(box).toHaveAccessibleDescription(/sem o seu nome/);
      const shape = layoutShape(tile('Senha'));

      await user.click(box);
      expect(
        await within(tile('Senha')).findByText('Pronto. Sua atividade não é mais contada, e o que já tinha sido contado foi apagado.'),
      ).toBeInTheDocument();
      expect(box).not.toBeChecked();
      expectStableLayout(tile('Senha'), shape);

      await user.click(box);
      expect(await within(tile('Senha')).findByText('Pronto. Sua atividade volta a ser contada a partir de agora.')).toBeInTheDocument();
      expect(box).toBeChecked();

      const puts = requests.filter((request) => request.method === 'PUT');
      await expect(Promise.all(puts.map((request) => request.json()))).resolves.toEqual([
        { activityMetrics: false },
        { activityMetrics: true },
      ]);
    });

    it('shows the saved choice when the page opens again', async () => {
      server.use(http.get(profilePaths.privacy, () => fixtureResponse(privacyOptedOut)));
      await openProfile();

      expect(await within(tile('Senha')).findByRole('checkbox', { name: label })).not.toBeChecked();
    });

    it('ignores a second change while the first is being saved', async () => {
      const user = userEvent.setup();
      let release: () => void = () => undefined;
      const answered = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.put(profilePaths.privacy, async () => {
          await answered;
          return fixtureResponse(privacyOptedOut);
        }),
      );
      const requests = recordRequests(profilePaths.privacy);
      await openProfile();
      const box = await within(tile('Senha')).findByRole('checkbox', { name: label });

      await user.click(box);
      expect(box).not.toBeChecked();
      await user.click(box);
      release();

      expect(await within(tile('Senha')).findByText(/não é mais contada/)).toBeInTheDocument();
      expect(requests.filter((request) => request.method === 'PUT')).toHaveLength(1);
    });

    it('says when the choice could not be saved, keeping the box as it was', async () => {
      const user = userEvent.setup();
      server.use(http.put(profilePaths.privacy, () => fixtureResponse(unavailable)));
      await openProfile();
      const box = await within(tile('Senha')).findByRole('checkbox', { name: label });

      await user.click(box);

      expect(await within(tile('Senha')).findByText('Não foi possível salvar agora. Tente de novo em instantes.')).toBeInTheDocument();
      expect(box).toBeChecked();
    });

    it('says when the choice could not be loaded, with no box', async () => {
      server.use(http.get(profilePaths.privacy, () => fixtureResponse(unavailable)));
      await openProfile();

      expect(
        await within(tile('Senha')).findByText('Não foi possível carregar esta opção agora. Tente de novo em instantes.'),
      ).toBeInTheDocument();
      expect(within(tile('Senha')).queryByRole('checkbox', { name: label })).not.toBeInTheDocument();
    });
  });

  describe('«Baixar meus dados»', () => {
    function stubDownload() {
      const blobs: Blob[] = [];
      const created = vi.fn((blob: Blob) => {
        blobs.push(blob);
        return 'blob:oglab-export';
      });
      const revoked = vi.fn();
      const links: HTMLAnchorElement[] = [];
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: created, revokeObjectURL: revoked }));
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        links.push(this);
      });
      return { blobs, created, revoked, links };
    }

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    /** The first file of a stored archive, `dados.json`, read from its local header. */
    async function firstFileOf(blob: Blob | undefined): Promise<{ name: string; text: string }> {
      const bytes = new Uint8Array(await (blob ?? new Blob()).arrayBuffer());
      const view = new DataView(bytes.buffer);
      const size = view.getUint32(18, true);
      const nameLength = view.getUint16(26, true);
      const decoder = new TextDecoder();
      return {
        name: decoder.decode(bytes.slice(30, 30 + nameLength)),
        text: decoder.decode(bytes.slice(30 + nameLength, 30 + nameLength + size)),
      };
    }

    it('downloads the export as a ZIP file and says so', async () => {
      const user = userEvent.setup();
      const download = stubDownload();
      await openProfile();

      await user.click(within(tile('Senha')).getByRole('button', { name: 'Baixar meus dados' }));

      expect(await within(tile('Senha')).findByText('Pronto. O arquivo com os seus dados e as suas fotos foi baixado.')).toBeInTheDocument();
      expect(download.links).toHaveLength(1);
      expect(download.links[0]?.download).toMatch(/^oglab-meus-dados-\d{4}-\d{2}-\d{2}\.zip$/);
      expect(download.links[0]?.href).toBe('blob:oglab-export');
      expect(download.revoked).toHaveBeenCalledWith('blob:oglab-export');
      expect(download.blobs[0]?.type).toBe('application/zip');
      const json = await firstFileOf(download.blobs[0]);
      expect(json.name).toBe('dados.json');
      expect(JSON.parse(json.text)).toEqual(exportDefault.body.export);
    });

    it('puts the account\'s own photos in the archive', async () => {
      const user = userEvent.setup();
      const download = stubDownload();
      const photo = { id: '9b2f1c4e-3d5a-4e8b-a1c7-0f6d2e8b4a90', state: 'attached', contentType: 'image/webp' };
      server.use(
        http.get(profilePaths.export, () => HttpResponse.json({ export: { ...exportDefault.body.export, images: [photo] } })),
        http.get(`/media/images/${photo.id}`, () => new HttpResponse(new Uint8Array([7, 7, 7]), { headers: { 'Content-Type': 'image/webp' } })),
      );
      await openProfile();

      await user.click(within(tile('Senha')).getByRole('button', { name: 'Baixar meus dados' }));

      expect(await within(tile('Senha')).findByText('Pronto. O arquivo com os seus dados e as suas fotos foi baixado.')).toBeInTheDocument();
      const archive = new TextDecoder().decode(new Uint8Array(await (download.blobs[0] ?? new Blob()).arrayBuffer()));
      expect(archive).toContain(`imagens/${photo.id}.webp`);
    });

    it('asks once while the export is being prepared', async () => {
      const user = userEvent.setup();
      stubDownload();
      let release: () => void = () => undefined;
      const answered = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get(profilePaths.export, async () => {
          await answered;
          return fixtureResponse(exportDefault);
        }),
      );
      const requests = recordRequests(profilePaths.export);
      await openProfile();
      const button = within(tile('Senha')).getByRole('button', { name: 'Baixar meus dados' });

      await user.click(button);
      expect(button).toHaveTextContent('Preparando…');
      await user.click(button);
      release();

      expect(await within(tile('Senha')).findByText('Pronto. O arquivo com os seus dados e as suas fotos foi baixado.')).toBeInTheDocument();
      expect(requests).toHaveLength(1);
    });

    it.each([
      { fixture: rateLimited, message: 'Você já baixou seus dados várias vezes na última hora. Tente de novo mais tarde.' },
      { fixture: unavailable, message: 'Não foi possível preparar os seus dados agora. Tente de novo em instantes.' },
    ])('says when the export failed ($fixture.status)', async ({ fixture, message }) => {
      const user = userEvent.setup();
      const download = stubDownload();
      server.use(http.get(profilePaths.export, () => fixtureResponse(fixture)));
      await openProfile();

      await user.click(within(tile('Senha')).getByRole('button', { name: 'Baixar meus dados' }));

      expect(await within(tile('Senha')).findByText(message)).toBeInTheDocument();
      expect(download.links).toHaveLength(0);
    });
  });

  describe('«Excluir minha conta»', () => {
    async function openErasure(user: User, session: 'signedIn' | 'admin' = 'signedIn') {
      await openProfile(session);
      await user.click(within(tile('Senha')).getByRole('button', { name: 'Excluir minha conta' }));
      return screen.getByRole('dialog', { name: 'Excluir minha conta' });
    }

    it('asks for the password before any request, and Cancelar changes nothing', async () => {
      const user = userEvent.setup();
      const requests = recordRequests(profilePaths.erasure);
      const dialog = await openErasure(user);

      expect(within(dialog).getByLabelText('Sua senha')).toHaveFocus();
      expect(dialog).toHaveAccessibleDescription(/apagada em 7 dias/);
      await user.click(within(dialog).getByRole('button', { name: 'Excluir conta' }));
      expect(within(dialog).getByLabelText('Sua senha')).toHaveAccessibleDescription('Digite sua senha.');
      await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(within(tile('Senha')).getByRole('button', { name: 'Excluir minha conta' })).toHaveFocus();
      expect(requests).toHaveLength(0);
    });

    it('says a wrong password next to its field', async () => {
      const user = userEvent.setup();
      const dialog = await openErasure(user);

      await user.type(within(dialog).getByLabelText('Sua senha'), mockWrongCurrentPassword);
      await user.click(within(dialog).getByRole('button', { name: 'Excluir conta' }));

      await waitFor(() => {
        expect(within(dialog).getByLabelText('Sua senha')).toHaveAccessibleDescription('Senha incorreta.');
      });
    });

    it('tells an admin to lose the role first', async () => {
      const user = userEvent.setup();
      const dialog = await openErasure(user, 'admin');

      await user.type(within(dialog).getByLabelText('Sua senha'), 'Atual#123');
      await user.click(within(dialog).getByRole('button', { name: 'Excluir conta' }));

      expect(await within(dialog).findByText(/Uma conta de admin não pode ser excluída/)).toBeInTheDocument();
    });

    it('shows a failed request in the dialog', async () => {
      const user = userEvent.setup();
      server.use(http.post(profilePaths.erasure, () => fixtureResponse(unavailable)));
      const dialog = await openErasure(user);

      await user.type(within(dialog).getByLabelText('Sua senha'), 'Atual#123');
      await user.click(within(dialog).getByRole('button', { name: 'Excluir conta' }));

      expect(await within(dialog).findByText('Não foi possível salvar agora. Tente de novo em instantes.')).toBeInTheDocument();
    });

    it('says when the account goes, then signs out', async () => {
      const user = userEvent.setup();
      const requests = recordRequests(profilePaths.erasure);
      const dialog = await openErasure(user);

      await user.type(within(dialog).getByLabelText('Sua senha'), 'Atual#123');
      await user.click(within(dialog).getByRole('button', { name: 'Excluir conta' }));

      const done = await screen.findByRole('dialog', { name: 'Pedido de exclusão recebido' });
      expect(done).toHaveAccessibleDescription(/serão apagados em 28 de dezembro de 2026/);
      await expect(requests[0]?.json()).resolves.toEqual({ password: 'Atual#123' });
      await user.click(within(done).getByRole('button', { name: 'Sair' }));

      expect(await screen.findByRole('button', { name: 'Entrar' })).toBeInTheDocument();
    });
  });

  describe('«Foto»', () => {
    const reduced = () => new Blob([new Uint8Array(2048)], { type: 'image/webp' });
    const photoFile = () => new File(['bytes'], 'planta.heic', { type: 'image/heic' });

    function stubImages() {
      let next = 0;
      const created = vi.fn(() => {
        next += 1;
        return `blob:oglab-photo-${String(next)}`;
      });
      const revoked = vi.fn();
      vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: created, revokeObjectURL: revoked }));
      vi.mocked(reduceImage).mockImplementation(() => Promise.resolve(reduced()));
      return { created, revoked };
    }

    function fileInput(photo: HTMLElement): HTMLInputElement {
      const input = photo.querySelector('input[type="file"]');
      if (!(input instanceof HTMLInputElement)) {
        throw new Error('No file input in «Foto»');
      }
      return input;
    }

    afterEach(() => {
      vi.unstubAllGlobals();
      vi.mocked(reduceImage).mockReset();
    });

    it('shows the initials with no photo, then sends, shows and removes one', async () => {
      const user = userEvent.setup();
      const images = stubImages();
      const uploads = recordRequests('/media/images');
      const saves = recordRequests(profilePaths.photo);
      await openProfile();
      const photo = tile('Foto');

      expect(within(photo).getByRole('img', { name: 'Sem foto' })).toHaveTextContent('AS');
      expect(within(photo).getByText(/apaga da imagem os dados escondidos/)).toBeInTheDocument();
      expect(fileInput(photo)).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/heic,image/heif');
      const picked = vi.spyOn(fileInput(photo), 'click');
      await user.click(within(photo).getByRole('button', { name: 'Escolher foto' }));
      expect(picked).toHaveBeenCalled();

      await user.upload(fileInput(photo), photoFile());

      expect(await within(photo).findByText('Foto salva.')).toBeInTheDocument();
      expect(reduceImage).toHaveBeenCalledWith(expect.any(File), 512, 1_048_576);
      expect(fileInput(photo)).toHaveValue('');
      const upload = uploads[0];
      expect(new URL(upload?.url ?? '').searchParams.get('use')).toBe('avatar');
      expect(upload?.headers.get('Content-Type')).toBe('image/webp');
      expect(await within(photo).findByRole('img', { name: 'Sua foto' })).toHaveAttribute('src', expect.stringMatching(/^blob:oglab-photo-/));
      expect(screen.getByRole('button', { name: 'Conta' }).querySelector('img')).toHaveAttribute('src', expect.stringMatching(/^blob:oglab-photo-/));

      await user.click(within(photo).getByRole('button', { name: 'Remover' }));

      expect(await within(photo).findByText('Foto removida.')).toBeInTheDocument();
      expect(within(photo).getByRole('img', { name: 'Sem foto' })).toBeInTheDocument();
      expect(within(photo).getByRole('button', { name: 'Escolher foto' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Conta' })).toHaveTextContent('AS');
      await waitFor(() => {
        expect(images.revoked).toHaveBeenCalledTimes(images.created.mock.calls.length);
      });
      const puts = saves.filter((request) => request.method === 'PUT');
      const sent: unknown = await puts[0]?.json();
      expect(JSON.stringify(sent)).toMatch(/^\{"imageId":"[0-9a-f-]{36}"\}$/);
      await expect(puts[1]?.json()).resolves.toEqual({ imageId: null });
    });

    it('says what failed: an image it cannot open, one too large, an upload or a save refused', async () => {
      const user = userEvent.setup();
      stubImages();
      await openProfile();
      const photo = tile('Foto');
      const shape = layoutShape(photo);

      vi.mocked(reduceImage).mockRejectedValueOnce(new UnreadableImageError('x'));
      await user.upload(fileInput(photo), photoFile());
      expect(await within(photo).findByText('Não foi possível abrir esta imagem. Use JPEG, PNG, WebP ou HEIC.')).toBeInTheDocument();
      expectStableLayout(photo, shape);

      vi.mocked(reduceImage).mockRejectedValueOnce(new ImageTooLargeError('x'));
      await user.upload(fileInput(photo), photoFile());
      expect(await within(photo).findByText('A imagem é grande demais.')).toBeInTheDocument();

      server.use(http.post('/media/images', () => fixtureResponse(tooLarge), { once: true }));
      await user.upload(fileInput(photo), photoFile());
      await waitFor(() => {
        expect(within(photo).getByRole('alert')).toHaveTextContent('A imagem é grande demais.');
      });

      server.use(http.put(profilePaths.photo, () => fixtureResponse(photoUnusable), { once: true }));
      await user.upload(fileInput(photo), photoFile());
      expect(await within(photo).findByText('Esta imagem não pode ser a foto. Escolha outra.')).toBeInTheDocument();

      server.use(http.put(profilePaths.photo, () => fixtureResponse(rateLimited), { once: true }));
      await user.upload(fileInput(photo), photoFile());
      expect(await within(photo).findByText('Muitas tentativas seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
      expectStableLayout(photo, shape);
      expect(within(photo).getByRole('img', { name: 'Sem foto' })).toBeInTheDocument();
    });

    it('offers no new photo while uploads are paused, keeps «Remover» and the tile\'s size', async () => {
      const user = userEvent.setup();
      stubImages();
      server.use(http.get(profilePaths.photo, () => fixtureResponse(photoDefault)));
      const uploads = recordRequests('/media/images');
      await openProfile();
      const photo = tile('Foto');
      const choose = await within(photo).findByRole('button', { name: 'Trocar foto' });
      const shape = layoutShape(photo);
      const pausedNote = within(photo).getByText('Envio de fotos pausado.').parentElement;
      const note = within(photo).getByText(/apaga da imagem os dados escondidos/);
      expect(pausedNote).toHaveClass('invisible');
      expect(pausedNote).toHaveAttribute('aria-hidden', 'true');

      // Paused after the page read the status: the upload is what finds out.
      resetMockMedia('paused');
      await user.upload(fileInput(photo), photoFile());

      // The upload answered the pause: the tile says so and reads the status again.
      await waitFor(() => {
        expect(within(photo).getByRole('alert')).toHaveTextContent('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
      });
      await waitFor(() => {
        expect(choose).toBeDisabled();
      });
      expect(pausedNote).not.toHaveClass('invisible');
      expect(pausedNote).toHaveAttribute('aria-hidden', 'false');
      expect(pausedNote).toHaveTextContent('Envio de fotos pausado. A equipe está revisando o espaço do OG Lab. Sua foto atual continua aparecendo.');
      expect(note).toHaveClass('invisible');
      expect(within(photo).getByRole('button', { name: 'Remover' })).toBeEnabled();
      expectStableLayout(photo, shape);
      expect(uploads).toHaveLength(1);

      await user.click(within(photo).getByRole('button', { name: 'Remover' }));
      expect(await within(photo).findByText('Foto removida.')).toBeInTheDocument();
      expect(within(photo).getByRole('button', { name: 'Escolher foto' })).toBeDisabled();
    });

    it('starts with the button unavailable when uploads are already paused', async () => {
      resetMockMedia('paused');
      await openProfile();
      const photo = tile('Foto');

      await waitFor(() => {
        expect(within(photo).getByRole('button', { name: 'Escolher foto' })).toBeDisabled();
      });
      expect(within(photo).getByText('Envio de fotos pausado.').parentElement).not.toHaveClass('invisible');
    });

    it('sends nothing while a photo is on its way, and keeps the same photo as it is', async () => {
      const user = userEvent.setup();
      stubImages();
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      vi.mocked(reduceImage).mockImplementationOnce(async () => {
        await held;
        return reduced();
      });
      const uploads = recordRequests('/media/images');
      await openProfile();
      const photo = tile('Foto');

      await user.upload(fileInput(photo), photoFile());
      expect(await within(photo).findByRole('button', { name: 'Enviando…' })).toBeInTheDocument();
      await user.upload(fileInput(photo), photoFile());
      release();
      await within(photo).findByText('Foto salva.');
      expect(reduceImage).toHaveBeenCalledTimes(1);
      expect(within(photo).getByRole('button', { name: 'Trocar foto' })).toBeInTheDocument();

      // A choice closed without a file sends nothing.
      fireChange(fileInput(photo));
      expect(uploads).toHaveLength(1);
    });

    it('shows the initials while the photo loads, and the photo once it arrives', async () => {
      stubImages();
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get(profilePaths.photo, () => fixtureResponse(photoDefault)),
        http.get('/media/images/:id', async () => {
          await held;
          return new HttpResponse(new Uint8Array([1]), { headers: { 'Content-Type': 'image/png' } });
        }),
      );
      await openProfile();
      const photo = tile('Foto');

      expect(await within(photo).findByRole('img', { name: 'Carregando sua foto' })).toHaveTextContent('AS');
      expect(within(photo).getByRole('button', { name: 'Trocar foto' })).toBeInTheDocument();
      release();
      expect(await within(photo).findByRole('img', { name: 'Sua foto' })).toBeInTheDocument();
    });
  });

  it('shows a failed reading with «Tentar novamente»', async () => {
    const user = userEvent.setup();
    // Every reading fails until «Tentar novamente»: the required dialogs mount after the legal
    // standing and read the profile again.
    let failing = true;
    server.use(http.get(profilePaths.profile, () => (failing ? fixtureResponse(unavailable) : undefined)));
    renderRoute('/perfil');

    expect(await screen.findByText('Não foi possível carregar seu perfil.')).toBeInTheDocument();
    failing = false;
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByLabelText('Apelido')).toBeInTheDocument();
  });
});

// design-system.md, «Layout stability»: a save, a refusal, a failure or typing never changes a
// tile's height. jsdom has no layout, so `expectStableLayout` checks what decides the height.
describe('the profile page keeps every tile the same size', () => {
  it('when the pronoun is saved, refused or fails', async () => {
    const user = userEvent.setup();
    server.use(http.put(profilePaths.pronoun, () => fixtureResponse(rateLimited), { once: true }));
    await openProfile();
    const pronoun = tile('Pronome');
    const shape = layoutShape(pronoun);

    await user.click(within(pronoun).getByRole('radio', { name: 'Ele' }));
    await user.click(within(pronoun).getByRole('button', { name: 'Salvar' }));
    await within(pronoun).findByText('Muitas tentativas seguidas. Aguarde um minuto e tente de novo.');
    expectStableLayout(pronoun, shape);

    await user.click(within(pronoun).getByRole('button', { name: 'Salvar' }));
    await within(pronoun).findByText('Pronome salvo.');
    expectStableLayout(pronoun, shape);
  });

  it('when the pronoun is missing', async () => {
    const user = userEvent.setup();
    const withoutPronoun = { ...profileDefault.body, profile: { ...profileDefault.body.profile, pronoun: null } };
    server.use(http.get(profilePaths.profile, () => fixtureResponse({ ...profileDefault, body: withoutPronoun })));
    await openProfile();
    const pronoun = tile('Pronome');
    const shape = layoutShape(pronoun);

    await user.click(within(pronoun).getByRole('button', { name: 'Salvar' }));

    expect(within(pronoun).getByRole('group', { name: 'Pronome' })).toHaveAccessibleDescription(/Escolha um pronome\.$/);
    expectStableLayout(pronoun, shape);
  });

  it('when the name and nickname are refused, fail or are saved', async () => {
    const user = userEvent.setup();
    server.use(http.put(profilePaths.identity, () => fixtureResponse(unavailable), { once: true }));
    await openProfile();
    const identity = tile('Nome e apelido');
    const shape = layoutShape(identity);
    const name = within(identity).getByLabelText('Nome · só membros veem');
    const nickname = within(identity).getByLabelText('Apelido');

    await user.clear(name);
    await user.clear(nickname);
    await user.type(nickname, 'a');
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));
    expect(nickname).toHaveAccessibleDescription(/Use de 3 a 20 letras/);
    expectStableLayout(identity, shape);

    await user.type(name, 'Ana');
    await user.clear(nickname);
    await user.type(nickname, 'bruno');
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));
    await within(identity).findByText('Não foi possível salvar agora. Tente de novo em instantes.');
    expectStableLayout(identity, shape);

    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));
    await within(identity).findByText('Esse @apelido já está em uso.');
    expectStableLayout(identity, shape);

    await user.clear(nickname);
    await user.type(nickname, 'ana.cultiva');
    await user.click(within(identity).getByRole('button', { name: 'Salvar' }));
    await within(identity).findByText('Nome e apelido salvos.');
    expectStableLayout(identity, shape);
  });

  it('when the password is typed, refused, fails or is changed', async () => {
    const user = userEvent.setup();
    server.use(http.post(profilePaths.password, () => fixtureResponse(rateLimited), { once: true }));
    await openProfile();
    const senha = tile('Senha');
    // The activity choice loads on its own; the tile's shape is read once it is in.
    await within(senha).findByRole('checkbox', { name: 'Contar minha atividade nas métricas do OG Lab' });
    const shape = layoutShape(senha);

    await user.type(within(senha).getByLabelText('Nova senha'), 'Ab1');
    expectStableLayout(senha, shape);

    await user.click(within(senha).getByRole('button', { name: 'Trocar senha' }));
    expect(within(senha).getByLabelText('Senha atual')).toHaveAccessibleDescription('Digite sua senha atual.');
    expectStableLayout(senha, shape);

    await user.clear(within(senha).getByLabelText('Nova senha'));
    await fillPassword(user, 'Atual#123', 'Nova#Senha1');
    await within(senha).findByText('Muitas tentativas seguidas. Aguarde um minuto e tente de novo.');
    expectStableLayout(senha, shape);

    await user.click(within(senha).getByRole('button', { name: 'Trocar senha' }));
    await within(senha).findByText('Senha trocada.');
    expectStableLayout(senha, shape);

    await fillPassword(user, mockWrongCurrentPassword, 'Nova#Senha1', 'Outra#Senha1');
    expectStableLayout(senha, shape);
    for (const label of ['Senha atual', 'Nova senha', 'Repita a nova senha']) {
      await user.clear(within(senha).getByLabelText(label));
    }
    await fillPassword(user, 'Atual#123', 'Oglab#2026');
    await waitFor(() => {
      expect(within(senha).getByLabelText('Nova senha')).toHaveAccessibleDescription(/Escolha outra senha/);
    });
    expectStableLayout(senha, shape);
  });

  it('while it loads: each placeholder keeps its tile’s title and the room of its messages', async () => {
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(profilePaths.profile, async () => {
        await held;
      }, { once: true }),
    );
    renderRoute('/perfil');

    expect(await screen.findByText('Carregando seu perfil…')).toBeInTheDocument();
    const loading = ['Nome e apelido', 'Foto', 'Pronome', 'Senha'].map((name) => reservedTexts(tile(name)));
    // The real titles, not bars: a bar of another height made a tile 1 to 10 px off when the profile arrived.
    for (const name of ['Nome e apelido', 'Foto', 'Pronome', 'Senha']) {
      expect(within(tile(name)).getByRole('heading', { level: 2, name })).toBeInTheDocument();
    }
    release();
    await screen.findByLabelText('Apelido');

    expect(['Nome e apelido', 'Foto', 'Pronome', 'Senha'].map((name) => reservedTexts(tile(name)))).toEqual(loading);
    expect(loading.every((texts) => texts.length > 0)).toBe(true);
  });
});

