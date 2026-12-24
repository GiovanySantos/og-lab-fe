import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import imageUnusable from '../../../contracts/creator-rooms/v1/image-unusable.json';
import messagesDefault from '../../../contracts/creator-rooms/v1/messages.default.json';
import { mockRoomPostAs, canalRoomId, mockRoomMessages } from '../../mocks/roomStore';
import { recordRequests } from '../../test/authMocks';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { formatDiaryTime } from '../diarios/api/diaryDates';
import { reportPath } from '../gestao/gestaoPaths';
import { reduceImage } from '../media/reduceImage';
import { roomPaths } from './room/roomApi';
import { parceirosPaths } from './parceirosPaths';

vi.mock('../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

/** The fixture's last message: @canal.do.cultivo's photo with a caption. */
const creatorPhoto = messagesDefault.body.messages.at(-1);
const creatorPhotoId = creatorPhoto?.id ?? '';
const creatorImage = creatorPhoto?.image ?? null;
const caption = /^Uso um punhado para 5 litros/;

const reduced = () => new Blob([new Uint8Array(4096)], { type: 'image/webp' });
const photoFile = () => new File(['bytes'], 'planta.heic', { type: 'image/heic' });

afterEach(() => {
  vi.mocked(reduceImage).mockReset();
});

async function openRoom(session?: 'admin') {
  const view = renderRoute(parceirosPaths.partner(canalRoomId), session === undefined ? {} : { session });
  const feed = await screen.findByRole('region', { name: 'Mensagens da sala' });
  await within(feed).findByText(/^Saiu o ep\. 13/);
  const form = screen.getByRole('textbox', { name: 'Mensagem' }).closest('form');
  if (form === null) {
    throw new Error('No composer');
  }
  return { ...view, feed, form };
}

/** The row of a message, where its actions are. */
function rowOf(inside: HTMLElement): HTMLElement {
  const row = inside.closest('[tabindex="-1"]');
  if (!(row instanceof HTMLElement)) {
    throw new Error('No message row');
  }
  return row;
}

function fileInput(container: HTMLElement): HTMLInputElement {
  const input = container.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('No file input');
  }
  return input;
}

function photoBox(inside: HTMLElement): HTMLElement {
  const box = inside.closest('[data-message-photo]');
  if (!(box instanceof HTMLElement)) {
    throw new Error('No photo');
  }
  return box;
}

describe('a room message with a photo', () => {
  it('shows the creator’s photo frameless, «Criador» and the time over it, and its text as a caption bubble', async () => {
    const { feed } = await openRoom();
    const button = await within(feed).findByRole('button', { name: 'Foto de @canal.do.cultivo, ampliar' });
    const box = photoBox(button);
    const row = rowOf(box);

    expect(box.style.aspectRatio).toBe('2048 / 1536');
    expect(box).toHaveClass('rounded-[1.375rem]', 'overflow-hidden');
    // No bubble, header or footer: the nickname is read, never drawn; «Criador» and the time sit over the photo.
    expect(within(row).getByText('@canal.do.cultivo')).toHaveClass('sr-only');
    expect(box.querySelector('[data-photo-marks]')).toHaveTextContent('Criador');
    expect(within(box).getByText(formatDiaryTime(creatorPhoto?.createdAt ?? '')).closest('span')).toHaveClass('absolute', 'bottom-2', 'right-2');
    expect(within(row).getByText(caption)).toHaveAttribute('data-photo-caption');
    expect(within(row).getByRole('button', { name: 'Denunciar' })).toBeInTheDocument();
  });

  it('marks no «Criador» over a member’s photo, and shows a photo alone with no caption', async () => {
    mockRoomPostAs(canalRoomId, 'zion', '', { id: creatorImage?.id ?? '', width: 2048, height: 1536 });
    const { feed } = await openRoom();
    const box = photoBox(await within(feed).findByRole('button', { name: 'Foto de @zion, ampliar' }));

    expect(box.querySelector('[data-photo-marks]')).toBeNull();
    expect(rowOf(box).querySelector('[data-photo-caption]')).toBeNull();
  });

  it('lets the author empty a photo’s caption, and still refuses an empty edit of a message with no photo', async () => {
    const user = userEvent.setup();
    mockRoomPostAs(canalRoomId, 'aninha', 'Minha planta', { id: creatorImage?.id ?? '', width: 1536, height: 2048 });
    const { feed } = await openRoom();
    let row = rowOf(await within(feed).findByText('Minha planta'));

    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    let dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(feed).queryByText('Minha planta')).not.toBeInTheDocument();
    expect(within(row).getByText(/^editada ·/)).toBeInTheDocument();

    row = rowOf(within(feed).getByText(/^Testei semana passada/));
    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Escreva a mensagem.')).toBeInTheDocument();
  });
});

describe('the room box’s photo', () => {
  it('sends a photo alone: uploaded as a message image, then posted with an empty text', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const uploads = recordRequests('/media/images');
    const posts = recordRequests(roomPaths.messages(canalRoomId));
    const { feed, form } = await openRoom();
    const box = within(form).getByRole('textbox', { name: 'Mensagem' });

    expect(box).toHaveAttribute('placeholder', 'Escreva na sala de @canal.do.cultivo…');
    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    expect(box).toHaveAttribute('placeholder', 'Legenda (opcional)');
    await user.click(within(form).getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
    });
    expect(uploads.find((request) => request.method === 'POST')?.url).toMatch(/\/media\/images\?use=message$/);
    const body: unknown = await posts.find((request) => request.method === 'POST')?.json();
    expect(Object.keys(body ?? {}).sort()).toEqual(['imageId', 'text']);
    expect(body).toMatchObject({ text: '' });
    expect(mockRoomMessages(canalRoomId).at(-1)).toMatchObject({ author: 'aninha', text: '' });
    expect(await within(feed).findAllByRole('img', { name: /^Foto de @aninha/ })).not.toHaveLength(0);
  });

  it('sends a photo with its caption, and text alone as before', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const posts = recordRequests(roomPaths.messages(canalRoomId));
    const { feed, form } = await openRoom();
    const box = within(form).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.type(box, 'A minha está assim.{Enter}');
    expect(await within(feed).findByText('A minha está assim.')).toHaveAttribute('data-photo-caption');

    await user.type(box, 'Só texto.{Enter}');
    expect(await within(feed).findByText('Só texto.')).not.toHaveAttribute('data-photo-caption');
    const bodies: unknown[] = await Promise.all(posts.filter((request) => request.method === 'POST').map((request) => request.json()));
    expect(bodies.at(-1)).toEqual({ text: 'Só texto.' });
  });

  it('asks for the photo again when og-lab-be will not attach it (422)', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(http.post(roomPaths.messages(canalRoomId), () => HttpResponse.json(imageUnusable.body, { status: imageUnusable.status })));
    const { form } = await openRoom();
    const box = within(form).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.type(box, 'Legenda{Enter}');

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('Não foi possível anexar esta foto. Escolha de novo.');
    });
    expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
    expect(box).toHaveValue('Legenda');
  });
});

describe('a room’s photo elsewhere', () => {
  it('reads «Foto» in Parceiros’ lists when the room’s newest message is only a photo', async () => {
    mockRoomPostAs(canalRoomId, 'zion', '', { id: creatorImage?.id ?? '', width: 2048, height: 1536 });
    renderRoute(parceirosPaths.home);

    await screen.findByRole('link', { name: 'Ver todas ›' });
    const creators = screen.getByRole('region', { name: 'Criadores de conteúdo' });
    const link = within(creators).getByRole('link', { name: /^@canal\.do\.cultivo/ });
    expect(link).toHaveTextContent(/@canal\.do\.cultivoFotoÚltima mensagem em /);
  });

  it('shows a reported room photo in «Denúncias» as a thumbnail', async () => {
    const user = userEvent.setup();
    const { feed } = await openRoom();
    const row = rowOf(await within(feed).findByRole('button', { name: 'Foto de @canal.do.cultivo, ampliar' }));

    await user.click(within(row).getByRole('button', { name: 'Denunciar' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /^Denunciar/ }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    renderRoute(reportPath(creatorPhotoId), { session: 'admin' });
    const detail = await screen.findByRole('region', { name: 'Mensagem denunciada' });
    const photo = await within(detail).findByRole('button', { name: 'Foto de @canal.do.cultivo, ampliar' });
    expect(photoBox(photo)).toHaveClass('w-48', 'rounded-[1.375rem]');
    expect(within(detail).getByText(caption)).toHaveAttribute('data-photo-caption');
  });
});
