import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import diariesDefault from '../../../contracts/diaries/v1/diaries.default.json';
import imageUnusable from '../../../contracts/diaries/v1/image-unusable.json';
import unavailable from '../../../contracts/diaries/v1/unavailable.json';
import paused from '../../../contracts/media/v1/paused.json';
import tooLarge from '../../../contracts/media/v1/too-large.json';
import reportsDefault from '../../../contracts/diaries/v1/reports.default.json';
import { mockPostAs } from '../../mocks/diariesHandlers';
import { resetMockMedia } from '../../mocks/mediaHandlers';
import { recordRequests } from '../../test/authMocks';
import { errorToastText } from '../../test/errorToast';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { reportPath } from '../gestao/gestaoPaths';
import { ImageTooLargeError, UnreadableImageError, reduceImage } from '../media/reduceImage';
import { diaryPaths } from './api/diariesApi';
import { diaryPath } from './diaryPaths';

vi.mock('../media/reduceImage', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../media/reduceImage')>();
  return { ...actual, reduceImage: vi.fn() };
});

const northern = diariesDefault.body.diaries[0]?.id ?? '';
const cobaloReport = reportsDefault.body.reports.find((entry) => entry.source === 'diary')?.messageId ?? '';

const reduced = () => new Blob([new Uint8Array(4096)], { type: 'image/webp' });
const photoFile = () => new File(['bytes'], 'planta.heic', { type: 'image/heic' });

afterEach(() => {
  vi.mocked(reduceImage).mockReset();
});

async function openNorthern() {
  const view = renderRoute(diaryPath(northern));
  const tile = await screen.findByRole('region', { name: 'Northern Lights no armário' });
  await within(tile).findByText(/Semana 3 de vega/);
  return { ...view, tile, feed: within(tile).getByRole('region', { name: 'Mensagens' }) };
}

/** The row of the message whose text matches, or of a photo alone by its time. */
function rowOf(feed: HTMLElement, text: RegExp | string): HTMLElement {
  const row = within(feed).getByText(text).closest('li');
  if (row === null) {
    throw new Error('No row for that message');
  }
  return row;
}

function fileInput(tile: HTMLElement): HTMLInputElement {
  const input = tile.querySelector('input[type="file"]');
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('No file input in the composer');
  }
  return input;
}

describe('a diary message with a photo', () => {
  it('shows the photo alone, frameless, with the time over it and its caption as a bubble under it', async () => {
    const { feed } = await openNorthern();
    const row = rowOf(feed, /Que vigor!/);
    const box = row.querySelector('[data-message-photo]');

    expect(box).not.toBeNull();
    if (!(box instanceof HTMLElement)) {
      return;
    }
    // Its room is reserved from the image's size before the bytes arrive, and kept after.
    expect(box.style.aspectRatio).toBe('1536 / 2048');
    expect(box).toHaveClass('rounded-[1.375rem]', 'w-80', 'max-h-90', 'max-md:w-full', 'overflow-hidden');
    const button = await within(box).findByRole('button', { name: 'Foto de @cobalo, ampliar' });
    expect(within(button).getByRole('img', { name: 'Foto de @cobalo' })).toHaveClass('object-cover', 'size-full');
    expect(box.style.aspectRatio).toBe('1536 / 2048');
    // No header or footer: the nickname is read, never drawn; the time sits over the photo.
    expect(row.querySelector('[data-nickname]')).toBeNull();
    expect(within(row).getByText('@cobalo')).toHaveClass('sr-only');
    expect(within(box).getByText('07:40').closest('span')).toHaveClass('absolute', 'bottom-2', 'right-2', 'bg-plant-black/75', 'text-off-white');
    const caption = within(row).getByText('Que vigor! Qual substrato você usou nesse ciclo?');
    expect(caption).toHaveAttribute('data-photo-caption');
    expect(within(caption).queryByText('07:40')).not.toBeInTheDocument();
  });

  it('shows a photo alone with no caption, and a placeholder of the same size while it loads', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get('/media/images/3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f', async () => {
        await held;
        return undefined;
      }),
    );
    const { feed } = await openNorthern();
    const loading = await within(feed).findByRole('img', { name: 'Foto de @aninha: carregando' });
    const box = loading.closest('[data-message-photo]');
    const row = loading.closest('li');

    expect(box).toBeInstanceOf(HTMLElement);
    expect(box instanceof HTMLElement ? box.style.aspectRatio : '').toBe('2048 / 1536');
    expect(row?.querySelector('[data-photo-caption]')).toBeNull();

    act(() => {
      release();
    });
    await waitFor(() => {
      expect(within(feed).getAllByRole('button', { name: 'Foto de @aninha, ampliar' })).toHaveLength(2);
    });
    expect(row?.querySelector('[data-message-photo]')).toBe(box);
  });

  it('says a photo that cannot be read is unavailable', async () => {
    server.use(http.get('/media/images/2f6b8d4a-1c3e-4a5b-9d7f-0e8c6a4b2d19', () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })));
    const { feed } = await openNorthern();

    expect(await within(feed).findByRole('img', { name: 'Foto de @cobalo: não foi possível carregar' })).toHaveTextContent('Foto indisponível');
  });

  it('opens the photo whole in a viewer, which «Fechar» and Escape close', async () => {
    const user = userEvent.setup();
    const { feed } = await openNorthern();
    const photo = await within(feed).findByRole('button', { name: 'Foto de @cobalo, ampliar' });

    expect(photo).toHaveAttribute('aria-haspopup', 'dialog');
    await user.click(photo);
    let viewer = screen.getByRole('dialog', { name: 'Foto de @cobalo' });
    expect(within(viewer).getByText('07/12/2026 às 07:40')).toBeInTheDocument();
    const whole = within(viewer).getByRole('img', { name: 'Foto de @cobalo' });
    expect(whole.style.aspectRatio).toBe('1536 / 2048');
    expect(whole.style.width).toContain('100cqw');
    await user.click(within(viewer).getByRole('button', { name: 'Fechar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(photo).toHaveFocus();

    photo.focus();
    await user.keyboard('{Enter}');
    viewer = screen.getByRole('dialog', { name: 'Foto de @cobalo' });
    expect(viewer).toBeInTheDocument();
    // The browser fires `cancel` on Escape; jsdom does not, so the test does.
    fireEvent(viewer, new Event('cancel', { cancelable: true }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('lets the author empty the caption of a photo, and marks the photo «editada»', async () => {
    const user = userEvent.setup();
    const { feed } = await openNorthern();
    const row = rowOf(feed, 'Dia 24. As folhas de cima já cobrem o vaso todo.');

    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(within(feed).queryByText('Dia 24. As folhas de cima já cobrem o vaso todo.')).not.toBeInTheDocument();
    expect(within(row).getByText(/^editada ·/)).toBeInTheDocument();
    expect(row.querySelector('[data-photo-caption]')).toBeNull();
  });

  it('still refuses an empty edit of a message with no photo', async () => {
    const user = userEvent.setup();
    const { feed } = await openNorthern();
    const row = rowOf(feed, /Semana 3 de vega/);

    await user.click(within(row).getByRole('button', { name: 'Editar' }));
    const dialog = screen.getByRole('dialog', { name: 'Editar mensagem' });
    await user.clear(within(dialog).getByRole('textbox', { name: 'Mensagem' }));
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));

    expect(within(dialog).getByRole('textbox', { name: 'Mensagem' })).toHaveAccessibleDescription(/Escreva a mensagem\.$/);
  });
});

describe('the composer’s photo', () => {
  it('attaches a photo inside the text box, shows it above, and removes it', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { tile } = await openNorthern();
    const form = within(tile).getByRole('textbox', { name: 'Mensagem' }).closest('form');
    if (form === null) {
      throw new Error('No composer');
    }
    const attach = within(form).getByRole('button', { name: 'Anexar foto' });
    const picked = vi.spyOn(fileInput(tile), 'click');

    expect(fileInput(tile)).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/heic,image/heif');
    // Inside the box, so the box keeps its width.
    expect(within(form).getByRole('textbox', { name: 'Mensagem' }).parentElement).toContainElement(attach);
    await user.click(attach);
    expect(picked).toHaveBeenCalled();

    await user.upload(fileInput(tile), photoFile());
    expect(await within(form).findByText('Foto anexada')).toBeInTheDocument();
    expect(reduceImage).toHaveBeenCalledWith(expect.any(File), 2048, 5_242_880);
    // From `md` one line; on a phone the second sentence takes the row's width (each copy hidden on the other size).
    expect(within(form).getByText(/^Até 1 foto por mensagem\./)).toHaveTextContent(
      'Até 1 foto por mensagem. O OG Lab apaga da foto os dados escondidos, como local e aparelho.',
    );
    expect(within(form).getAllByText('O OG Lab apaga da foto os dados escondidos, como local e aparelho.')).toHaveLength(2);
    expect(within(form).getByRole('img', { name: 'Foto escolhida' })).toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: 'Mensagem' })).toHaveAttribute('placeholder', 'Legenda (opcional)');
    expect(fileInput(tile)).toHaveValue('');

    await user.click(within(form).getByRole('button', { name: 'Remover foto' }));
    expect(within(form).queryByText('Foto anexada')).not.toBeInTheDocument();
    expect(within(form).getByRole('textbox', { name: 'Mensagem' })).toHaveFocus();
    expect(within(form).getByRole('textbox', { name: 'Mensagem' })).toHaveAttribute('placeholder', 'Escreva no diário');
  });

  it('sends a photo alone: reduced, uploaded as a message image, then posted with an empty text', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const uploads = recordRequests('/media/images');
    const posts = recordRequests(diaryPaths.messages(northern));
    const { tile, feed } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    await user.click(box);
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(within(tile).queryByText('Foto anexada')).not.toBeInTheDocument();
    });
    const upload = uploads.find((request) => request.method === 'POST');
    expect(upload?.url).toMatch(/\/media\/images\?use=message$/);
    const post = posts.find((request) => request.method === 'POST');
    const body: unknown = await post?.json();
    expect(Object.keys(body ?? {}).sort()).toEqual(['imageId', 'text']);
    expect(body).toMatchObject({ text: '' });
    const imageId = typeof body === 'object' && body !== null && 'imageId' in body ? body.imageId : null;
    expect(imageId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    expect(await within(feed).findAllByRole('img', { name: /^Foto de @aninha/ })).toHaveLength(3);
    expect(box).toHaveAttribute('placeholder', 'Escreva no diário');
  });

  it('sends a photo with its caption, telling screen readers it is sending the photo', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const posts = recordRequests(diaryPaths.messages(northern));
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post('/media/images', async () => {
        await held;
        return undefined;
      }),
    );
    const { tile, feed } = await openNorthern();

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    await user.type(within(tile).getByRole('textbox', { name: 'Mensagem' }), '  Dia 30, flora chegando.  ');
    await user.click(within(tile).getByRole('button', { name: 'Enviar' }));
    expect(within(tile).getAllByText('Enviando foto…')).toHaveLength(2);
    expect(within(tile).getByRole('button', { name: 'Anexar foto' })).toBeDisabled();
    expect(within(tile).queryByRole('button', { name: 'Remover foto' })).not.toBeInTheDocument();
    act(() => {
      release();
    });

    const caption = await within(feed).findByText('Dia 30, flora chegando.');
    expect(caption).toHaveAttribute('data-photo-caption');
    const body: unknown = await posts.find((request) => request.method === 'POST')?.json();
    expect(body).toMatchObject({ text: 'Dia 30, flora chegando.' });
  });

  it.each([
    ['too large after reducing', new ImageTooLargeError('x'), 'A imagem é grande demais.'],
    ['unreadable here', new UnreadableImageError('x'), 'Não foi possível abrir esta imagem. Use JPEG, PNG, WebP ou HEIC.'],
  ])('says so when the photo is %s, attaching nothing', async (_case, failure, message) => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockRejectedValue(failure);
    const { tile } = await openNorthern();

    await user.upload(fileInput(tile), photoFile());
    expect(await within(tile).findByText(message, { selector: '[data-composer-line]' })).toBeInTheDocument();
    expect(within(tile).queryByText('Foto anexada')).not.toBeInTheDocument();
    expect(errorToastText()).toContain(message);
  });

  it('says why an upload was refused, keeping the photo and the text', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(http.post('/media/images', () => HttpResponse.json(tooLarge.body, { status: tooLarge.status })));
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    await user.type(box, 'Legenda{Enter}');

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('A imagem é grande demais.');
    });
    expect(box).toHaveValue('Legenda');
    expect(within(tile).getByText('Foto anexada')).toBeInTheDocument();
  });

  it('asks for the photo again when og-lab-be will not attach it (422)', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(
      http.post(diaryPaths.messages(northern), () => HttpResponse.json(imageUnusable.body, { status: imageUnusable.status })),
    );
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    await user.type(box, 'Legenda{Enter}');

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('Não foi possível anexar esta foto. Escolha de novo.');
    });
    expect(within(tile).queryByText('Foto anexada')).not.toBeInTheDocument();
    expect(box).toHaveValue('Legenda');
  });

  it('sends the photo once when only the post failed, and posts it on the next try', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const uploads = recordRequests('/media/images');
    let failures = 1;
    server.use(
      http.post(diaryPaths.messages(northern), () => {
        if (failures > 0) {
          failures -= 1;
          return HttpResponse.json(unavailable.body, { status: unavailable.status });
        }
        return undefined;
      }),
    );
    const { tile, feed } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    await user.type(box, 'Segunda tentativa{Enter}');
    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('Não foi possível enviar. Tente de novo.');
    });
    await user.click(within(tile).getByRole('button', { name: 'Enviar' }));

    expect(await within(feed).findByText('Segunda tentativa')).toHaveAttribute('data-photo-caption');
    expect(uploads.filter((request) => request.method === 'POST')).toHaveLength(1);
  });
});

describe('the composer while uploads are paused', () => {
  const pausedNote = 'Envio de fotos pausado enquanto a equipe revisa o espaço.';

  it('offers no photo, says why above the box, and still sends text', async () => {
    const user = userEvent.setup();
    resetMockMedia('paused');
    const posts = recordRequests(diaryPaths.messages(northern));
    const { tile, feed } = await openNorthern();
    const attach = within(tile).getByRole('button', { name: 'Anexar foto' });
    const picked = vi.spyOn(fileInput(tile), 'click');

    const pill = await within(tile).findByText(pausedNote);
    expect(pill).toHaveAttribute('data-composer-paused');
    expect(pill).toHaveClass('rounded-[1.375rem]');
    expect(attach).toHaveAttribute('aria-disabled', 'true');
    expect(attach).toHaveAccessibleDescription(pausedNote);
    // Still a focus stop, so focus never drops; a press does nothing.
    expect(attach).toBeEnabled();
    await user.click(attach);
    expect(picked).not.toHaveBeenCalled();

    await user.type(within(tile).getByRole('textbox', { name: 'Mensagem' }), 'Só texto durante a pausa{Enter}');
    expect(await within(feed).findByText('Só texto durante a pausa')).toBeInTheDocument();
    expect(posts.filter((request) => request.method === 'POST')).toHaveLength(1);
  });

  it('offers the photo while uploads are open, with no pill', async () => {
    const { tile } = await openNorthern();
    const attach = within(tile).getByRole('button', { name: 'Anexar foto' });

    await waitFor(() => {
      expect(tile.querySelector('[data-composer-paused]')).toBeNull();
    });
    expect(attach).not.toHaveAttribute('aria-disabled');
    expect(attach).not.toHaveAccessibleDescription();
  });

  it('says the pause when a photo chosen before it is refused (507), and reads the status again', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    // Paused after the composer read the status: the upload is what finds out.
    resetMockMedia('paused');
    await user.type(box, 'Legenda{Enter}');

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
    });
    expect(errorToastText()).toContain('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
    expect(await within(tile).findByText(pausedNote)).toBeInTheDocument();
    expect(within(tile).getByRole('button', { name: 'Anexar foto' })).toHaveAttribute('aria-disabled', 'true');
    expect(box).toHaveValue('Legenda');
    expect(within(tile).getByText('Foto anexada')).toBeInTheDocument();
  });

  it('says the pause for a 507 answered by the upload itself', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    server.use(http.post('/media/images', () => HttpResponse.json(paused.body, { status: paused.status })));
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    await user.upload(fileInput(tile), photoFile());
    await within(tile).findByText('Foto anexada');
    await user.click(within(tile).getByRole('button', { name: 'Enviar' }));

    await waitFor(() => {
      expect(box).toHaveAccessibleDescription('O envio de imagens está pausado enquanto a equipe revisa o espaço.');
    });
  });
});

describe('photos elsewhere', () => {
  it('shows «Foto» on Início when the pinned diary’s last message is a photo alone', async () => {
    mockPostAs(northern, 'cobalo', '', { id: '3c4d5e6f-7a8b-4c9d-8e0f-1a2b3c4d5e6f', width: 2048, height: 1536 });
    renderRoute('/');

    const link = await screen.findByRole('link', { name: 'Diário fixado Northern Lights no armário' });
    expect(await within(link).findByText('Foto')).toBeInTheDocument();
  });

  it('shows a reported photo in «Denúncias» as a thumbnail that opens the viewer', async () => {
    const user = userEvent.setup();
    renderRoute(reportPath(cobaloReport), { session: 'admin' });
    const detail = await screen.findByRole('region', { name: 'Mensagem denunciada' });
    const photo = await within(detail).findByRole('button', { name: 'Foto de @cobalo, ampliar' });
    const box = photo.closest('[data-message-photo]');

    expect(box).toHaveClass('w-48', 'max-h-60', 'rounded-[1.375rem]');
    expect(within(detail).getByText('Que vigor! Qual substrato você usou nesse ciclo?')).toHaveAttribute('data-photo-caption');
    await user.click(photo);
    expect(screen.getByRole('dialog', { name: 'Foto de @cobalo' })).toBeInTheDocument();
  });
});

/** Pastes into `target` what the clipboard holds: its files and the types it lists. */
function paste(target: HTMLElement, files: readonly File[], types: readonly string[] = ['Files']): boolean {
  return fireEvent.paste(target, { clipboardData: { files, types } });
}

describe('pasting a photo into the composer', () => {
  const screenshot = () => new File(['bytes'], 'image.png', { type: 'image/png' });

  it('attaches an image pasted into the box, as if picked', async () => {
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });
    const image = screenshot();

    // A paste the composer takes is not also pasted as text.
    expect(paste(box, [new File(['notes'], 'notas.txt', { type: 'text/plain' }), image])).toBe(false);
    expect(await within(tile).findByText('Foto anexada')).toBeInTheDocument();
    expect(reduceImage).toHaveBeenCalledWith(image, 2048, 5_242_880);
    expect(box).toHaveAttribute('placeholder', 'Legenda (opcional)');
  });

  it('leaves a paste with text, or with no image, as text', async () => {
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    // Cells or rich text copied with a picture of themselves.
    expect(paste(box, [screenshot()], ['text/plain', 'text/html', 'Files'])).toBe(true);
    expect(paste(box, [], ['text/plain'])).toBe(true);
    expect(reduceImage).not.toHaveBeenCalled();
    expect(within(tile).queryByText('Foto anexada')).not.toBeInTheDocument();
  });

  it('says so when the pasted image cannot be read', async () => {
    vi.mocked(reduceImage).mockRejectedValue(new UnreadableImageError('x'));
    const { tile } = await openNorthern();

    paste(within(tile).getByRole('textbox', { name: 'Mensagem' }), [screenshot()]);
    const message = 'Não foi possível abrir esta imagem. Use JPEG, PNG, WebP ou HEIC.';
    expect(
      await within(tile).findByText(message, {
        selector: '[data-composer-line]',
      }),
    ).toBeInTheDocument();
  });

  it('takes one image at a time: a paste while the first is prepared is dropped', async () => {
    let finish: (blob: Blob) => void = () => undefined;
    vi.mocked(reduceImage).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    paste(box, [screenshot()]);
    expect(
      await within(tile).findByText('Preparando foto…', {
        selector: 'p:not([role])',
      }),
    ).toBeInTheDocument();
    expect(paste(box, [screenshot()])).toBe(false);
    act(() => {
      finish(reduced());
    });
    expect(await within(tile).findByText('Foto anexada')).toBeInTheDocument();
    expect(reduceImage).toHaveBeenCalledTimes(1);
  });

  it('keeps the photo being sent when an image is pasted meanwhile', async () => {
    const user = userEvent.setup();
    vi.mocked(reduceImage).mockResolvedValue(reduced());
    let release: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(diaryPaths.messages(northern), async () => {
        await held;
        return undefined;
      }),
    );
    const { tile, feed } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });

    paste(box, [screenshot()]);
    await within(tile).findByText('Foto anexada');
    await user.type(box, 'Colada{Enter}');
    expect(
      await within(tile).findByText('Enviando foto…', {
        selector: 'p:not([role])',
      }),
    ).toBeInTheDocument();
    paste(box, [screenshot()]);
    release();

    expect(await within(feed).findByText('Colada')).toHaveAttribute('data-photo-caption');
    expect(reduceImage).toHaveBeenCalledTimes(1);
    expect(within(tile).queryByText('Foto anexada')).not.toBeInTheDocument();
  });

  it('says the pause instead of taking a pasted image while uploads are paused', async () => {
    resetMockMedia('paused');
    const { tile } = await openNorthern();
    const box = within(tile).getByRole('textbox', { name: 'Mensagem' });
    await within(tile).findByText('Envio de fotos pausado enquanto a equipe revisa o espaço.');

    expect(paste(box, [screenshot()])).toBe(false);
    expect(
      await within(tile).findByText('Envio de fotos pausado enquanto a equipe revisa o espaço.', { selector: '[data-composer-line]' }),
    ).toBeInTheDocument();
    expect(reduceImage).not.toHaveBeenCalled();
    expect(errorToastText()).toContain('Envio de fotos pausado');
  });
});
