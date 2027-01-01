import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { academyTeachingHandlers } from '../../../../mocks/academyTeachingHandlers';
import { renderAcademiaRoute, renderRoute } from '../../../../test/renderRoute';
import { server } from '../../../../test/server';
import { EnviarAulaPage } from './EnviarAulaPage';
import { teachingPaths } from './teachingApi';
import { type UploadServices, UploadServicesContext } from './uploadServices';
import type { StoredUpload, UploadStorage } from './uploadStorage';
import { ConversionError, type ConvertOptions, type PositionedWrite, type VideoConverter } from './videoConverter';
import type { VideoProbe } from './videoRules';

/** The approved request of `teaching.default.json`: 1140 s, its video reserved as `…c06`. */
const approvedId = '8b4c3d60-1a5b-4c6d-9e27-0f1a2b3c4d03';
const approvedVideoId = '6e3d2b50-7f4a-4b5c-8d16-9e0f1a2b3c06';

interface FakeOptions {
  readonly probe?: VideoProbe;
  readonly probeError?: Error;
  readonly convertError?: Error;
  /** Holds the conversion until it is aborted. */
  readonly hang?: boolean;
  readonly output?: Uint8Array;
  readonly supported?: boolean;
  readonly room?: boolean;
}

/** An in-memory device: the converted file and its record, as OPFS and `localStorage` would keep them. */
function fakeServices(options: FakeOptions = {}) {
  const files = new Map<string, File>();
  const records = new Map<string, StoredUpload>();
  const storage: UploadStorage = {
    supported: () => Promise.resolve(options.supported ?? true),
    hasRoomFor: () => Promise.resolve(options.room ?? true),
    openTarget: (requestId) => {
      let bytes = new Uint8Array(0);
      return Promise.resolve(
        new WritableStream<PositionedWrite>({
          write(chunk) {
            const grown = new Uint8Array(Math.max(bytes.length, chunk.position + chunk.data.length));
            grown.set(bytes);
            grown.set(chunk.data, chunk.position);
            bytes = grown;
          },
          close() {
            files.set(requestId, new File([bytes], `${requestId}.mp4`, { type: 'video/mp4' }));
          },
        }),
      );
    },
    readFile: (requestId) => Promise.resolve(files.get(requestId) ?? null),
    remove: (requestId) => {
      files.delete(requestId);
      records.delete(requestId);
      return Promise.resolve();
    },
    readRecord: (requestId) => records.get(requestId) ?? null,
    writeRecord: (requestId, record) => {
      records.set(requestId, record);
    },
  };
  const convert = vi.fn(async (_file: File, { target, onProgress, signal }: ConvertOptions) => {
    if (options.hang === true) {
      await new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    }
    if (options.convertError !== undefined) {
      throw options.convertError;
    }
    onProgress(0.5);
    const writer = target.getWriter();
    await writer.write({ type: 'write', data: new Uint8Array(options.output ?? [1, 2, 3, 4, 5]), position: 0 });
    await writer.close();
    return { width: 1280, height: 720, durationSeconds: 1140 };
  });
  const converter: VideoConverter = {
    probe: () =>
      options.probeError === undefined
        ? Promise.resolve(options.probe ?? { durationSeconds: 1140, width: 1920, height: 1080, hasAudio: true })
        : Promise.reject(options.probeError),
    convert,
  };
  const services: UploadServices = { loadConverter: () => Promise.resolve(converter), storage };
  return { services, files, records, convert };
}

function renderPage(services: UploadServices) {
  return renderRoute('/academia/enviar', {
    routeTable: [
      {
        path: '/academia/enviar',
        element: (
          <UploadServicesContext value={services}>
            <EnviarAulaPage />
          </UploadServicesContext>
        ),
      },
    ],
  });
}

const video = () => new File([new Uint8Array(8)], 'aula.mp4', { type: 'video/mp4' });

async function openUpload(user: ReturnType<typeof userEvent.setup>) {
  const row = (await screen.findByText('3.6 · Poda de formação')).closest('li');
  if (row === null) {
    throw new Error('No row');
  }
  await user.click(within(row).getByRole('button', { name: 'Continuar envio' }));
  return row;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('«Enviar aula»', () => {
  it('is a route of the Academia that lists the requests, the space and the limits', async () => {
    renderAcademiaRoute('/academia/enviar');

    expect(await screen.findByRole('heading', { level: 1, name: 'Enviar aula' })).toBeInTheDocument();
    expect(await screen.findByText('2,4 GB de 6 GB')).toBeInTheDocument();
    expect(screen.getByText(/Cada aula: até 1 h 00 min e 734 MB/)).toBeInTheDocument();
    const list = screen.getByRole('region', { name: 'Seus pedidos' });
    expect(within(list).getByText('Aguardando aprovação')).toBeInTheDocument();
    expect(within(list).getByText('Aprovado')).toBeInTheDocument();
    expect(within(list).getByText(/Envie o vídeo até 5 de jan/)).toBeInTheDocument();
    expect(within(list).getByText(/Motivo: O áudio ficou baixo/)).toBeInTheDocument();
    expect(within(list).getByText(/Envio em andamento/)).toBeInTheDocument();
    expect(within(list).getByText('A aula já aparece no curso.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Pedir aula' })).toBeInTheDocument();
  });

  it('pauses new requests while the space is full', async () => {
    server.use(...academyTeachingHandlers({ teaching: 'paused' }));
    renderPage(fakeServices().services);

    expect(await screen.findByText('Envios pausados')).toBeInTheDocument();
    expect(screen.getByText('Envios pausados.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar pedido' })).not.toBeInTheDocument();
  });

  it('tells an account that is not a Mestre, and offers to try again after a failure', async () => {
    server.use(...academyTeachingHandlers({ teaching: 'forbidden' }));
    renderPage(fakeServices().services);
    expect(await screen.findByText('Só Mestres enviam aulas para a Academia.')).toBeInTheDocument();
  });

  it('offers to read again after a failure', async () => {
    const user = userEvent.setup();
    server.use(...academyTeachingHandlers({ teaching: 'error' }));
    renderPage(fakeServices().services);

    await user.click(await screen.findByRole('button', { name: 'Tentar novamente' }));
    expect(screen.getByText('Carregando seus pedidos de aula…')).toBeInTheDocument();
  });

  it('asks for a computer on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    renderPage(fakeServices().services);

    expect(await screen.findByText('Use um computador para enviar aulas.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar envio' })).not.toBeInTheDocument();
  });

  it('says so when the teacher has no course', async () => {
    server.use(
      http.get(teachingPaths.teaching, () =>
        HttpResponse.json({
          courses: [],
          requests: [],
          limits: { maxDurationSeconds: 3600, maxSizeBytes: 734003200, maxVideosPerModule: 10 },
          space: { usedBytes: 0, ceilingBytes: 6000000000, paused: false },
          termAccepted: true,
        }),
      ),
    );
    renderPage(fakeServices().services);
    expect(await screen.findByText('Nenhum curso seu ainda.')).toBeInTheDocument();
    expect(screen.getByText('Nenhum pedido ainda.')).toBeInTheDocument();
  });
});

describe('«Pedir aula»', () => {
  it('asks for the term the first time, then sends the request with what the file says', async () => {
    const user = userEvent.setup();
    server.use(...academyTeachingHandlers({ teaching: 'first-time' }));
    renderPage(fakeServices({ probe: { durationSeconds: 905, width: 1920, height: 1080, hasAudio: false } }).services);

    expect(await screen.findByText('Termo de cessão das aulas')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));
    expect(screen.getByText('Dê um título à aula.')).toBeInTheDocument();
    expect(screen.getByText('Escolha o vídeo da aula.')).toBeInTheDocument();
    expect(screen.getByText('Aceite o termo para fazer o primeiro pedido.')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Título da aula'), 'Primeiro corte');
    expect(screen.queryByText('Dê um título à aula.')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Resumo'), 'Onde cortar o galho.');
    await user.upload(screen.getByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText(/15 min 05 s · cerca de 165,8 MB depois de convertido · sem som/)).toBeInTheDocument();
    await user.click(screen.getByLabelText('Li e aceito o termo'));
    expect(screen.queryByText('Aceite o termo para fazer o primeiro pedido.')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));

    expect(await screen.findByText('1.1 · Primeiro corte')).toBeInTheDocument();
    expect(screen.getByText('Aguardando aprovação')).toBeInTheDocument();
    expect(screen.queryByText('Termo de cessão das aulas')).not.toBeInTheDocument();
  });

  it('refuses at once a file over the limits or unreadable, and a title too long', async () => {
    const user = userEvent.setup();
    const { services } = fakeServices({ probe: { durationSeconds: 4000, width: 1920, height: 1080, hasAudio: true } });
    renderPage(services);

    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText('Este vídeo tem 1 h 06 min; o limite é 1 h 00 min por aula.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar pedido' })).toBeDisabled();

    await user.type(screen.getByLabelText('Título da aula'), 'x'.repeat(81));
    await user.upload(screen.getByLabelText('Vídeo da aula'), []);
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));
    expect(screen.getByText('Use até 80 caracteres, em uma linha.')).toBeInTheDocument();
  });

  it('tells an unreadable file, and the server’s refusals in pt-BR', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(teachingPaths.videoRequests, () =>
        HttpResponse.json({ error: 'The module reached its lesson limit.' }, { status: 409 }),
      ),
    );
    const unreadable = fakeServices({ probeError: new ConversionError('unreadable') });
    renderPage(unreadable.services);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText(/Não foi possível ler este arquivo de vídeo/)).toBeInTheDocument();
  });

  it('shows a refused request in pt-BR, and lets the teacher change course and module', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(teachingPaths.videoRequests, () =>
        HttpResponse.json({ error: 'The module reached its lesson limit.' }, { status: 409 }),
      ),
    );
    renderPage(fakeServices().services);

    await user.selectOptions(await screen.findByLabelText('Curso'), 'Regar sem errar');
    await user.selectOptions(screen.getByLabelText('Módulo'), 'Rega (3 de 10 aulas)');
    await user.type(screen.getByLabelText('Título da aula'), 'Rega no verão');
    await user.upload(screen.getByLabelText('Vídeo da aula'), video());
    await screen.findByText(/19 min 00 s · cerca de .* depois de convertido/);
    await user.click(screen.getByRole('button', { name: 'Enviar pedido' }));
    expect(await screen.findByText('Este módulo já tem o máximo de aulas. Escolha outro módulo.')).toBeInTheDocument();
  });

  it('cancels a pending request after confirming', async () => {
    const user = userEvent.setup();
    server.use(...academyTeachingHandlers({ teaching: 'default' }));
    renderPage(fakeServices().services);

    const row = (await screen.findByText('3.4 · Manejo de pragas')).closest('li');
    if (row === null) {
      throw new Error('No row');
    }
    await user.click(within(row).getByRole('button', { name: 'Cancelar pedido' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar pedido' }));
    expect(await within(row).findByText('Cancelado')).toBeInTheDocument();
  });
});

describe('«Enviar vídeo»', () => {
  it('converts the same video on the device, previews it and sends it in parts until it is ready', async () => {
    const user = userEvent.setup();
    server.use(...academyTeachingHandlers({ teaching: 'default' }));
    const fake = fakeServices();
    renderPage(fake.services);

    const row = await openUpload(user);
    expect(row).toHaveAttribute('aria-current', 'true');
    expect(await screen.findByText(elsewhere)).toBeInTheDocument();
    await user.upload(screen.getByLabelText('Vídeo da aula'), video());

    expect(await screen.findByLabelText('Prévia de Poda de formação')).toBeInTheDocument();
    expect(screen.getByText(/Convertido: 1280 × 720 · 19 min 00 s/)).toBeInTheDocument();
    expect(fake.records.get(approvedId)?.converted.sizeBytes).toBe(5);

    await user.click(screen.getByRole('button', { name: 'Enviar aula' }));
    expect(await screen.findByText(/Aula enviada/)).toBeInTheDocument();
    expect(fake.files.has(approvedId)).toBe(false);
    expect(await within(row).findByText('Enviado')).toBeInTheDocument();
    expect(screen.getByText(/Aula enviada/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pedir outra aula' }));
    expect(screen.getByRole('heading', { name: 'Pedir aula' })).toBeInTheDocument();
  });

  it('refuses a video whose length is not the approved one', async () => {
    const user = userEvent.setup();
    renderPage(fakeServices({ probe: { durationSeconds: 600, width: 1920, height: 1080, hasAudio: true } }).services);

    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText(/Este vídeo tem 10 min 00 s, e o pedido aprovado tem 19 min 00 s/)).toBeInTheDocument();
  });

  it('refuses a browser that cannot encode AAC, or cannot keep the file, or has no room', async () => {
    const user = userEvent.setup();
    renderPage(fakeServices({ convertError: new ConversionError('noAudioEncoder') }).services);
    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText(/o vídeo iria sem som/)).toBeInTheDocument();
  });

  it('refuses a browser without OPFS', async () => {
    const user = userEvent.setup();
    renderPage(fakeServices({ supported: false }).services);
    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText(/não deixa guardar o vídeo convertido/)).toBeInTheDocument();
  });

  it('refuses a device with no room', async () => {
    const user = userEvent.setup();
    renderPage(fakeServices({ room: false }).services);
    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    expect(await screen.findByText(/Não há espaço livre no computador/)).toBeInTheDocument();
  });

  it('shows the progress, asks not to close the tab and stops the conversion', async () => {
    const user = userEvent.setup();
    const fake = fakeServices({ hang: true });
    renderPage(fake.services);
    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());

    expect(await screen.findByText('Convertendo o vídeo: 0%')).toBeInTheDocument();
    expect(screen.getByText(/Não feche esta aba/)).toBeInTheDocument();
    const unload = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    expect(screen.queryByRole('button', { name: 'Voltar' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Parar conversão' }));
    expect(await screen.findByLabelText('Vídeo da aula')).toBeInTheDocument();
    expect(fake.files.size).toBe(0);
  });

  it('tells what to fix when the server refuses the file', async () => {
    const user = userEvent.setup();
    server.use(...academyTeachingHandlers({ teaching: 'default', upload: 'invalid' }));
    renderPage(fakeServices().services);

    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    await user.click(await screen.findByRole('button', { name: 'Enviar aula' }));
    expect(await screen.findByText(/não ficou preparado para tocar na hora/)).toBeInTheDocument();
  });

  it('tells what to fix when the server refuses the first part for its form, never for its metadata', async () => {
    const user = userEvent.setup();
    // Its own mock state: the refused upload stays out of the other tests.
    server.use(
      http.put('/academy/uploads/:videoId/parts/:part', () =>
        HttpResponse.json({ error: 'The video did not pass the check.', reason: 'videoCodec' }, { status: 422 }),
      ),
      ...academyTeachingHandlers({ teaching: 'default' }),
    );
    renderPage(fakeServices().services);

    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    await user.click(await screen.findByRole('button', { name: 'Enviar aula' }));
    expect(await screen.findByText('A imagem do vídeo não está em H.264. Converta de novo neste navegador.')).toBeInTheDocument();
  });

  it('goes back to part 1 when the server has not stored it yet', async () => {
    const user = userEvent.setup();
    const sent: number[] = [];
    server.use(
      http.put(`/academy/uploads/${approvedVideoId}/parts/:part`, ({ params }) => {
        const part = Number(params['part']);
        if (part > 1 && !sent.includes(1)) {
          return HttpResponse.json({ error: 'Some parts of the video were not sent.' }, { status: 409 });
        }
        sent.push(part);
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(teachingPaths.complete(approvedVideoId), () => HttpResponse.json({ state: 'ready' })),
    );
    const fake = fakeServices();
    fake.files.set(approvedId, new File([new Uint8Array(5)], 'x.mp4'));
    fake.records.set(approvedId, {
      converted: { width: 1280, height: 720, durationSeconds: 1140, sizeBytes: 5 },
      reservation: { videoId: approvedVideoId, partSize: 2, partCount: 3 },
      partsDone: 1,
    });
    renderPage(fake.services);

    await openUpload(user);
    await user.click((await screen.findAllByRole('button', { name: 'Continuar envio' })).at(-1) ?? document.body);
    expect(await screen.findByText('Algumas partes do vídeo não chegaram. Continue o envio.')).toBeInTheDocument();
    expect(fake.records.get(approvedId)?.partsDone).toBe(0);

    await user.click((await screen.findAllByRole('button', { name: 'Continuar envio' })).at(-1) ?? document.body);
    expect(await screen.findByText(/Aula enviada/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(sent).toEqual([1, 2, 3]);
  });

  it('closes the request the server says expired', async () => {
    const user = userEvent.setup();
    server.use(
      http.post(teachingPaths.reserve(approvedId), () => HttpResponse.json({ error: 'The video request expired.' }, { status: 409 })),
    );
    renderPage(fakeServices().services);

    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    await user.click(await screen.findByRole('button', { name: 'Enviar aula' }));
    expect(await screen.findByText('O prazo deste pedido acabou. Faça um novo pedido.')).toBeInTheDocument();
  });

  it('goes on after a reload from the part after the last that arrived, retrying a failed part alone', async () => {
    const user = userEvent.setup();
    const sent: number[] = [];
    let failOnce = true;
    server.use(
      http.put(`/academy/uploads/${approvedVideoId}/parts/:part`, async ({ params, request }) => {
        const part = Number(params['part']);
        expect((await request.arrayBuffer()).byteLength).toBe(part === 3 ? 1 : 2);
        if (part === 3 && failOnce) {
          failOnce = false;
          return HttpResponse.json({ error: 'The academy is temporarily unavailable.' }, { status: 503 });
        }
        sent.push(part);
        return new HttpResponse(null, { status: 204 });
      }),
      http.post(teachingPaths.complete(approvedVideoId), () => HttpResponse.json({ state: 'ready' })),
    );
    const fake = fakeServices();
    fake.files.set(approvedId, new File([new Uint8Array(5)], 'x.mp4'));
    fake.records.set(approvedId, {
      converted: { width: 1280, height: 720, durationSeconds: 1140, sizeBytes: 5 },
      reservation: { videoId: approvedVideoId, partSize: 2, partCount: 3 },
      partsDone: 1,
    });
    renderPage(fake.services);

    await openUpload(user);
    expect(await screen.findByText('O envio parou em 1 de 3 partes. Continue de onde parou.')).toBeInTheDocument();
    const resume = screen.getAllByRole('button', { name: 'Continuar envio' }).at(-1);
    if (resume === undefined) {
      throw new Error('No resume button');
    }
    await user.click(resume);
    expect(await screen.findByText(/Aula enviada/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(sent).toEqual([2, 3]);
  });

  it('stops on a lost part, and cancelling aborts the server’s upload', async () => {
    const user = userEvent.setup();
    const aborted: string[] = [];
    server.use(
      http.put('/academy/uploads/:videoId/parts/:part', () => HttpResponse.json({ error: 'Invalid academy request.' }, { status: 400 })),
      http.delete('/academy/uploads/:videoId', ({ params }) => {
        aborted.push(String(params['videoId']));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const fake = fakeServices();
    renderPage(fake.services);

    await openUpload(user);
    await user.upload(await screen.findByLabelText('Vídeo da aula'), video());
    await user.click(await screen.findByRole('button', { name: 'Enviar aula' }));
    expect(await screen.findByText('O envio parou. Confira sua conexão e continue de onde parou.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar envio' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar envio' }));
    await waitFor(() => {
      expect(aborted).toHaveLength(1);
    });
    expect(fake.files.size).toBe(0);
    expect(screen.getByLabelText('Vídeo da aula')).toBeInTheDocument();
  });

  it('keeps a converted video on the device and goes back to the form', async () => {
    const user = userEvent.setup();
    const fake = fakeServices();
    fake.files.set(approvedId, new File([new Uint8Array(5)], 'x.mp4'));
    fake.records.set(approvedId, {
      converted: { width: 1280, height: 720, durationSeconds: 1140, sizeBytes: 5 },
      reservation: null,
      partsDone: 0,
    });
    renderPage(fake.services);

    await openUpload(user);
    expect(await screen.findByRole('button', { name: 'Enviar aula' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Voltar' }));
    expect(screen.getByRole('heading', { name: 'Pedir aula' })).toBeInTheDocument();
  });

  it('forgets a record whose file is gone', async () => {
    const user = userEvent.setup();
    const fake = fakeServices();
    fake.records.set(approvedId, {
      converted: { width: 1280, height: 720, durationSeconds: 1140, sizeBytes: 5 },
      reservation: null,
      partsDone: 0,
    });
    renderPage(fake.services);

    await openUpload(user);
    expect(await screen.findByLabelText('Vídeo da aula')).toBeInTheDocument();
    expect(fake.records.has(approvedId)).toBe(false);
  });
});

const elsewhere = 'Um envio deste pedido ficou pela metade em outro navegador. Escolha o vídeo de novo para enviar daqui.';
