import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, getResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import imageUnusable from '../../../contracts/discussions/v1/image-unusable.json';
import messagesDefault from '../../../contracts/discussions/v1/messages.default.json';
import unavailable from '../../../contracts/discussions/v1/unavailable.json';
import paused from '../../../contracts/media/v1/paused.json';
import tooLarge from '../../../contracts/media/v1/too-large.json';
import { discussionsHandlers, mockReplyAs } from '../../mocks/discussionsHandlers';
import { resetMockMedia } from '../../mocks/mediaHandlers';
import { issueMockSession } from '../../mocks/sessionHandlers';
import { recordRequests } from '../../test/authMocks';
import { errorToastText } from '../../test/errorToast';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { formatDiaryTime } from '../diarios/api/diaryDates';
import { reportPath } from '../gestao/gestaoPaths';
import { ImageTooLargeError, UnreadableImageError, reduceImage } from '../media/reduceImage';
import { discussionPaths } from './api/discussionPaths';
import { discussionPath, discussoesPath } from './discussoesPaths';

vi.mock('../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

/** «Folhas amarelando na 3ª semana de flora», the fixture's feed. */
const folhas = '5d1a7c3e-2b4f-4a6d-8e9f-0a1b2c3d4e51';
const [opening, cobaloReply, , , cobaloPhoto] = messagesDefault.body.messages;
const openingText = opening?.text ?? '';
const cobaloPhotoId = cobaloPhoto?.id ?? '';

const reduced = () => new Blob([new Uint8Array(4096)], { type: 'image/webp' });
const photoFile = () => new File(['bytes'], 'planta.heic', { type: 'image/heic' });

afterEach(() => {
  vi.mocked(reduceImage).mockReset();
});

async function openFolhas(session?: 'admin') {
  const view = renderRoute(discussionPath(folhas), session === undefined ? {} : { session });
  const feed = await screen.findByRole('region', { name: 'Mensagens' });
  await within(feed).findByText(/Tá na semana 3/);
  const form = screen.getByRole('textbox', { name: 'Resposta' }).closest('form');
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

describe('a discussion message with a photo', () => {
  it('shows the opening photo frameless, «Abertura» and the time over it, and its text as a caption bubble', async () => {
    const { feed } = await openFolhas();
    const button = await within(feed).findByRole('button', { name: 'Foto de @aninha, ampliar' });
    const box = photoBox(button);
    const row = rowOf(box);

    expect(box.style.aspectRatio).toBe('1536 / 2048');
    expect(box).toHaveClass('rounded-[1.375rem]', 'w-80', 'max-h-90', 'max-md:w-full', 'overflow-hidden');
    expect(box).not.toHaveClass('ring-2');
    expect(within(button).getByRole('img', { name: 'Foto de @aninha' })).toHaveClass('object-cover', 'size-full');
    // No header or footer: the nickname is read, never drawn; the marks and the time sit over the photo.
    expect(within(row).getByText('@aninha')).toHaveClass('sr-only');
    const marks = box.querySelector('[data-photo-marks]');
    expect(marks).toHaveClass('absolute', 'top-2', 'left-2');
    expect(marks).toHaveTextContent('Abertura');
    const time = within(box).getByText(formatDiaryTime(opening?.createdAt ?? '')).closest('span');
    expect(time).toHaveClass('absolute', 'bottom-2', 'right-2', 'bg-plant-black/75');
    const caption = within(row).getByText(/As de baixo começaram/);
    expect(caption).toHaveAttribute('data-photo-caption');
    expect(caption).toHaveTextContent(openingText.replace(/\n/g, ' '), { normalizeWhitespace: true });
  });

  it('shows a photo alone with no caption, and a placeholder of the same size while it loads', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get(`/media/images/${cobaloPhoto?.image?.id ?? ''}`, async () => {
        await held;
        return undefined;
      }),
    );
    const { feed } = await openFolhas();
    const loading = await within(feed).findByRole('img', { name: 'Foto de @cobalo: carregando' });
    const box = photoBox(loading);

    expect(box.style.aspectRatio).toBe('2048 / 1536');
    expect(rowOf(box).querySelector('[data-photo-caption]')).toBeNull();
    expect(box.querySelector('[data-photo-marks]')).toBeNull();

    act(() => {
      release();
    });
    expect(await within(box).findByRole('button', { name: 'Foto de @cobalo, ampliar' })).toBeInTheDocument();
    expect(within(rowOf(box)).getByRole('button', { name: 'Denunciar' })).toBeInTheDocument();
  });

  it('says a photo that cannot be read is unavailable', async () => {
    server.use(http.get(`/media/images/${opening?.image?.id ?? ''}`, () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })));
    const { feed } = await openFolhas();

    expect(await within(feed).findByRole('img', { name: 'Foto de @aninha: não foi possível carregar' })).toHaveTextContent('Foto indisponível');
  });

  it('rings the photo that solved the discussion and marks it «Resposta» over it', async () => {
    const user = userEvent.setup();
    const { feed } = await openFolhas();
    const photo = await within(feed).findByRole('button', { name: 'Foto de @cobalo, ampliar' });

    await user.click(within(rowOf(photo)).getByRole('button', { name: 'Marcar como resposta' }));
    await waitFor(() => {
      expect(photoBox(photo)).toHaveClass('ring-2', 'ring-success-green');
    });
    expect(photoBox(photo).querySelector('[data-photo-marks]')).toHaveTextContent('Resposta');
  });

  it('opens the photo whole in a viewer, which «Fechar» and Escape close', async () => {
    const user = userEvent.setup();
    const { feed } = await openFolhas();
    const photo = await within(feed).findByRole('button', { name: 'Foto de @cobalo, ampliar' });

    await user.click(photo);
    let viewer = screen.getByRole('dialog', { name: 'Foto de @cobalo' });
    expect(within(viewer).getByText(/^13\/12\/2026 às /)).toBeInTheDocument();
    expect(within(viewer).getByRole('img', { name: 'Foto de @cobalo' }).style.aspectRatio).toBe('2048 / 1536');
    await user.click(within(viewer).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(photo).toHaveFocus();

    await user.keyboard('{Enter}');
    viewer = screen.getByRole('dialog', { name: 'Foto de @cobalo' });
    // The browser fires `cancel` on Escape; jsdom does not, so the test does.
    fireEvent(viewer, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets the author empty the opening photo’s caption, and marks the photo «editada»', async () => {
    const user = userEvent.setup();
    const { feed } = await openFolhas();
    const row = rowOf(within(feed).getByText(/As de baixo começaram/));

    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(feed).queryByText(/As de baixo começaram/)).not.toBeInTheDocument();
    expect(within(row).getByText(/^editada ·/)).toBeInTheDocument();
    expect(row.querySelector('[data-photo-caption]')).toBeNull();
    expect(row.querySelector('[data-photo-marks]')).toHaveTextContent('Abertura');
  });

  it('still refuses an empty edit of a message with no photo', async () => {
    const user = userEvent.setup();
    const { feed, form } = await openFolhas();

    await user.type(within(form).getByRole('textbox', { name: 'Resposta' }), 'Só texto.{Enter}');
    const row = rowOf(await within(feed).findByText('Só texto.'));
    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(await within(dialog).findByText('Escreva a mensagem.')).toBeInTheDocument();
  });

  it('shows no photo on a message the moderation removed', async () => {
    const user = userEvent.setup();
    mockReplyAs(folhas, 'zion', 'Olha a minha.', { id: cobaloPhoto?.image?.id ?? '', width: 2048, height: 1536 });
    const { feed } = await openFolhas('admin');
    const row = rowOf(await within(feed).findByText('Olha a minha.'));

    await user.click(within(row).getByRole('button', { name: 'Remover' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover mensagem?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Fora do tema.');
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));

    await waitFor(() => {
      expect(within(feed).queryByText('Olha a minha.')).not.toBeInTheDocument();
    });
    expect(within(feed).getAllByText('Mensagem removida pela moderação.')).toHaveLength(2);
    expect(within(feed).queryAllByRole('button', { name: 'Foto de @zion, ampliar' })).toEqual([]);
  });
});

describe('the reply box’s photo', () => {
  it('attaches a photo inside the box, shows it above with the caption placeholder, and removes it', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { form } = await openFolhas();
    const box = within(form).getByRole('textbox', { name: 'Resposta' });
    const attach = within(form).getByRole('button', { name: 'Anexar foto' });

    expect(fileInput(form)).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/heic,image/heif');
    expect(box.parentElement).toContainElement(attach);
    expect(box).toHaveAttribute('placeholder', 'Responder a @aninha…');
    await user.upload(fileInput(form), photoFile());
    expect(await within(form).findByText('Foto anexada')).toBeInTheDocument();
    expect(reduceImage).toHaveBeenCalledWith(expect.any(File), 2048, 5_242_880);
    expect(within(form).getByRole('img', { name: 'Foto escolhida' })).toBeInTheDocument();
    expect(box).toHaveAttribute('placeholder', 'Legenda (opcional)');

    await user.click(within(form).getByRole('button', { name: 'Remover foto' }));
    expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
    expect(box).toHaveFocus();
    expect(box).toHaveAttribute('placeholder', 'Responder a @aninha…');
  });

  it('sends a photo alone: uploaded as a message image, then posted with an empty text', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const uploads = recordRequests('/media/images');
    const posts = recordRequests(discussionPaths.messages(folhas));
    const { feed, form } = await openFolhas();

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.click(within(form).getByRole('button', { name: 'Responder' }));

    await waitFor(() => {
      expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
    });
    expect(uploads.find((request) => request.method === 'POST')?.url).toMatch(/\/media\/images\?use=message$/);
    const body: unknown = await posts.find((request) => request.method === 'POST')?.json();
    expect(Object.keys(body ?? {}).sort()).toEqual(['imageId', 'text']);
    expect(body).toMatchObject({ text: '' });
    expect(await within(feed).findAllByRole('img', { name: /^Foto de @aninha/ })).toHaveLength(2);
  });

  it('sends a photo with its caption', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { feed, form } = await openFolhas();

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.type(within(form).getByRole('textbox', { name: 'Resposta' }), 'A minha está assim.{Enter}');

    expect(await within(feed).findByText('A minha está assim.')).toHaveAttribute('data-photo-caption');
  });

  it.each([
    ['too large after reducing', new ImageTooLargeError('x'), 'A imagem é grande demais.'],
    ['unreadable here', new UnreadableImageError('x'), 'Não foi possível abrir esta imagem. Use JPEG, PNG, WebP ou HEIC.'],
  ])('says so when the photo is %s, attaching nothing', async (_case, failure, message) => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockRejectedValue(failure);
    const { form } = await openFolhas();

    await user.upload(fileInput(form), photoFile());
    expect(await within(form).findByText(message, { selector: '[data-composer-line]' })).toBeInTheDocument();
    expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
  });

  it('asks for the photo again when og-lab-be will not attach it (422)', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(
      http.post(discussionPaths.messages(folhas), () => HttpResponse.json(imageUnusable.body, { status: imageUnusable.status })),
    );
    const { form } = await openFolhas();
    const box = within(form).getByRole('textbox', { name: 'Resposta' });

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.type(box, 'Legenda{Enter}');

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('Não foi possível anexar esta foto. Escolha de novo.');
    });
    expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
    expect(box).toHaveValue('Legenda');
  });

  it('sends the photo once when only the post failed', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const uploads = recordRequests('/media/images');
    let failures = 1;
    server.use(
      http.post(discussionPaths.messages(folhas), () => {
        if (failures > 0) {
          failures -= 1;
          return HttpResponse.json(unavailable.body, { status: unavailable.status });
        }
        return undefined;
      }),
    );
    const { feed, form } = await openFolhas();
    const box = within(form).getByRole('textbox', { name: 'Resposta' });

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.type(box, 'Segunda tentativa{Enter}');
    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('Não foi possível concluir agora. Tente de novo em instantes.');
    });
    await user.click(within(form).getByRole('button', { name: 'Responder' }));

    expect(await within(feed).findByText('Segunda tentativa')).toHaveAttribute('data-photo-caption');
    expect(uploads.filter((request) => request.method === 'POST')).toHaveLength(1);
  });

  it('offers no photo while uploads are paused, and still sends text', async () => {
    const user = userEvent.setup();
    resetMockMedia('paused');
    const { feed, form } = await openFolhas();
    const attach = within(form).getByRole('button', { name: 'Anexar foto' });

    const pill = await within(form).findByText('Envio de fotos pausado enquanto a equipe revisa o espaço.');
    expect(pill).toHaveAttribute('data-composer-paused');
    expect(attach).toHaveAttribute('aria-disabled', 'true');
    expect(attach).toHaveAccessibleDescription('Envio de fotos pausado enquanto a equipe revisa o espaço.');

    await user.type(within(form).getByRole('textbox', { name: 'Resposta' }), 'Só texto durante a pausa{Enter}');
    expect(await within(feed).findByText('Só texto durante a pausa')).toBeInTheDocument();
  });

  it('says the pause when the upload is refused (507)', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(http.post('/media/images', () => HttpResponse.json(paused.body, { status: paused.status })));
    const { form } = await openFolhas();
    const box = within(form).getByRole('textbox', { name: 'Resposta' });

    await user.upload(fileInput(form), photoFile());
    await within(form).findByText('Foto anexada');
    await user.click(within(form).getByRole('button', { name: 'Responder' }));

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
    });
    expect(errorToastText()).toContain('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
  });
});

describe('«Nova discussão» with a photo', () => {
  async function openDialog() {
    const user = userEvent.setup();
    renderRoute(discussoesPath);
    await user.click(await screen.findByRole('button', { name: 'Nova discussão' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova discussão' });
    await user.click(within(dialog).getByRole('button', { name: 'Pragas' }));
    return { user, dialog };
  }

  it('offers one optional photo in a row that keeps its size, and publishes a discussion of a title and a photo', async () => {
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const posts = recordRequests(discussionPaths.list);
    const { user, dialog } = await openDialog();
    const row = within(dialog).getByText('Foto (opcional)').closest('[data-composer-photo]');

    expect(row).toHaveTextContent('Até 1 foto por mensagem.');
    expect(within(dialog).getByRole('button', { name: 'Anexar foto' })).toBeInTheDocument();
    expect(fileInput(dialog)).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/heic,image/heif');

    // A photo does not stand in for the title.
    await user.upload(fileInput(dialog), photoFile());
    expect(await within(dialog).findByText('Foto anexada')).toBeInTheDocument();
    expect(within(dialog).getByText('Foto anexada').closest('[data-composer-photo]')).toBe(row);
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByText('Dê um título à discussão.')).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Ácaro rajado?');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Ácaro rajado?' })).toBeInTheDocument();
    const feed = screen.getByRole('region', { name: 'Mensagens' });
    expect(await within(feed).findByRole('button', { name: 'Foto de @aninha, ampliar' })).toBeInTheDocument();
    const body: unknown = await posts.find((request) => request.method === 'POST')?.json();
    expect(Object.keys(body ?? {}).sort()).toEqual(['forumId', 'imageId', 'text', 'title', 'topicIds']);
    expect(body).toMatchObject({ text: '', title: 'Ácaro rajado?' });
  });

  it('removes the photo, back to the empty row, with focus on «Mensagem»', async () => {
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { user, dialog } = await openDialog();

    await user.upload(fileInput(dialog), photoFile());
    await user.click(await within(dialog).findByRole('button', { name: 'Remover foto' }));
    expect(within(dialog).getByText('Foto (opcional)')).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: 'Mensagem' })).toHaveFocus();

    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Ácaro rajado?');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByText('Escreva a mensagem.')).toBeInTheDocument();
  });

  it('says why a photo cannot be used', async () => {
    vi.mocked(reduceImage).mockRejectedValue(new UnreadableImageError('x'));
    const { user, dialog } = await openDialog();

    await user.upload(fileInput(dialog), photoFile());
    expect(
      await within(dialog).findByText('Não foi possível abrir esta imagem. Use JPEG, PNG, WebP ou HEIC.', { selector: '[role="alert"] *' }),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Foto (opcional)')).toBeInTheDocument();
  });

  it.each([
    ['refuses the upload', '/media/images', tooLarge, 'A imagem é grande demais.', true],
    ['will not attach the photo', discussionPaths.list, imageUnusable, 'Não foi possível anexar esta foto. Escolha de novo.', false],
  ])('says so when og-lab-be %s, keeping the photo only when it may still be sent', async (_case, path, fixture, message, kept) => {
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(http.post(path, () => HttpResponse.json(fixture.body, { status: fixture.status })));
    const { user, dialog } = await openDialog();

    await user.upload(fileInput(dialog), photoFile());
    await within(dialog).findByText('Foto anexada');
    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Ácaro rajado?');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));

    expect(await within(dialog).findByText(message, { selector: '[role="alert"] *' })).toBeInTheDocument();
    expect(within(dialog).queryByText('Foto anexada') !== null).toBe(kept);
  });

  it('attaches an image pasted into the title or the message', async () => {
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { dialog } = await openDialog();
    const screenshot = new File(['bytes'], 'image.png', { type: 'image/png' });

    expect(
      fireEvent.paste(within(dialog).getByRole('textbox', { name: 'Título' }), {
        clipboardData: { files: [screenshot], types: ['Files'] },
      }),
    ).toBe(false);
    expect(await within(dialog).findByText('Foto anexada')).toBeInTheDocument();
    expect(reduceImage).toHaveBeenCalledWith(screenshot, 2048, 5_242_880);

    fireEvent.paste(within(dialog).getByRole('textbox', { name: 'Mensagem' }), {
      clipboardData: { files: [screenshot], types: ['Files'] },
    });
    await waitFor(() => {
      expect(reduceImage).toHaveBeenCalledTimes(2);
    });
  });

  it('keeps the photo being published when an image is pasted meanwhile', async () => {
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(discussionPaths.list, async () => {
        await held;
        return undefined;
      }),
    );
    const { user, dialog } = await openDialog();
    const title = within(dialog).getByRole('textbox', { name: 'Título' });
    const clipboardData = {
      files: [new File(['bytes'], 'image.png', { type: 'image/png' })],
      types: ['Files'],
    };

    fireEvent.paste(title, { clipboardData });
    await within(dialog).findByText('Foto anexada');
    await user.type(title, 'Ácaro rajado?');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByText('Enviando foto…')).toBeInTheDocument();
    fireEvent.paste(title, { clipboardData });
    release();

    expect(await screen.findByRole('heading', { level: 2, name: 'Ácaro rajado?' })).toBeInTheDocument();
    expect(reduceImage).toHaveBeenCalledTimes(1);
  });

  it('says the pause in the row while uploads are paused', async () => {
    resetMockMedia('paused');
    const { dialog } = await openDialog();
    const attach = within(dialog).getByRole('button', { name: 'Anexar foto' });

    await waitFor(() => {
      expect(attach).toHaveAttribute('aria-disabled', 'true');
    });
    expect(attach).toHaveAccessibleDescription('Envio de fotos pausado enquanto a equipe revisa o espaço.');
  });
});

describe('a reported discussion photo in «Denúncias»', () => {
  it('shows the photo as a thumbnail that opens the viewer, and «Foto» in the queue', async () => {
    const user = userEvent.setup();
    const reported = await getResponse(
      discussionsHandlers({ discussions: 'default' }),
      new Request(new URL(discussionPaths.reports(folhas, cobaloPhotoId), window.location.origin), {
        method: 'POST',
        headers: { Authorization: `Bearer ${issueMockSession()}` },
      }),
    );
    expect(reported?.status).toBe(204);

    renderRoute(reportPath(cobaloPhotoId), { session: 'admin' });
    const detail = await screen.findByRole('region', { name: 'Mensagem denunciada' });
    const photo = await within(detail).findByRole('button', { name: 'Foto de @cobalo, ampliar' });

    expect(photoBox(photo)).toHaveClass('w-48', 'max-h-60', 'rounded-[1.375rem]');
    expect(detail.querySelector('[data-photo-caption]')).toBeNull();
    expect(within(detail).getByText('Discussão')).toBeInTheDocument();
    const queue = screen.getByRole('region', { name: 'Denúncias abertas' });
    expect(within(queue).getByRole('link', { name: /^Foto @cobalo · / })).toBeInTheDocument();
    await user.click(photo);
    expect(screen.getByRole('dialog', { name: 'Foto de @cobalo' })).toBeInTheDocument();
    expect(cobaloReply?.image).toBeNull();
  });
});
