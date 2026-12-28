import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { SendResult } from './betaApi';
import type { ReportBody } from './betaContract';
import { note, resetJournal } from './journal';
import { ReportDialog } from './ReportDialog';
import type { ReportServices } from './reportServices';

function services(overrides: Partial<ReportServices> = {}) {
  const sent: { body: ReportBody; token: string | null }[] = [];
  const kept: ReportBody[] = [];
  const all: ReportServices = {
    token: () => Promise.resolve('t'),
    upload: () => Promise.resolve('9a1b2c3d-0000-4000-8000-000000000001'),
    reduce: (file) => Promise.resolve(file),
    deliver: (body, token): Promise<SendResult> => {
      sent.push({ body, token });
      return Promise.resolve({ kind: 'stored', reference: 'R-0042' });
    },
    keep: (body) => {
      kept.push(body);
      return true;
    },
    newId: () => '5c1f0d2e-8a4b-4c3d-9e7f-1a2b3c4d5e6f',
    copy: () => Promise.resolve(),
    facts: () => [{ label: 'Navegador e sistema', value: 'Chrome 131 · Android' }],
    appVersion: () => 'B3k9x2Qa',
    ...overrides,
  };
  return { all, sent, kept };
}

function open(all: ReportServices, onQueued = vi.fn(), onClose = vi.fn()) {
  render(<ReportDialog services={all} onClose={onClose} onQueued={onQueued} />);
  return { onQueued, onClose, user: userEvent.setup() };
}

afterEach(() => {
  resetJournal(null);
});

describe('the report dialog', () => {
  it('sends the kind, the text, whether the tester got stuck and what goes along', async () => {
    resetJournal(null, () => 1_000);
    note('page', '/diarios');
    note('request', 'GET /diaries → 503 em 28 ms', true);
    window.history.replaceState(null, '', '/diarios/3f8e');
    const { all, sent } = services();
    const { user } = open(all);

    expect(screen.getByRole('heading', { name: 'Relatar um problema' })).toBeInTheDocument();
    expect(screen.getByText(/seus últimos 2 passos, 1 deles com falha/)).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Fiquei confuso' }));
    await user.click(screen.getByRole('radio', { name: 'Não, fiquei travado' }));
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), '  Tentei abrir. Deu erro.  ');
    await user.click(screen.getByRole('button', { name: 'Ver tudo o que vai junto' }));
    expect(screen.getByText(/seu @apelido, seus papéis/)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Seus últimos passos' })).toHaveTextContent('servidor · GET /diaries → 503 em 28 ms');
    await user.click(screen.getByRole('button', { name: 'Esconder detalhes' }));
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));

    expect(await screen.findByRole('heading', { name: 'Relato enviado' })).toBeInTheDocument();
    expect(screen.getByText('R-0042')).toBeInTheDocument();
    expect(sent).toEqual([
      {
        token: 't',
        body: {
          clientId: '5c1f0d2e-8a4b-4c3d-9e7f-1a2b3c4d5e6f',
          kind: 'confusing',
          blocked: true,
          text: 'Tentei abrir. Deu erro.',
          imageId: null,
          page: '/diarios/3f8e',
          context: {
            appVersion: 'B3k9x2Qa',
            device: [{ label: 'Navegador e sistema', value: 'Chrome 131 · Android' }],
            steps: [
              { at: 0, kind: 'page', text: '/diarios', bad: false },
              { at: 0, kind: 'request', text: 'GET /diaries → 503 em 28 ms', bad: true },
            ],
          },
        },
      },
    ]);
    window.history.replaceState(null, '', '/');
  });

  it('asks for the text before sending, and refuses one over the limit', async () => {
    const { all, sent } = services();
    const { user } = open(all);
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    expect(await screen.findByText('Escreva o que aconteceu.')).toBeInTheDocument();

    const field = screen.getByRole('textbox', { name: 'Descreva' });
    await user.click(field);
    await user.paste('a'.repeat(4001));
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    expect(await screen.findByText('Use no máximo 4.000 caracteres.')).toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('attaches a chosen or pasted image for a member, and sends its id', async () => {
    const upload = vi.fn(() => Promise.resolve('9a1b2c3d-0000-4000-8000-000000000001'));
    const { all, sent } = services({ upload });
    const { user } = open(all);
    const image = new File(['x'], 'print.png', { type: 'image/png' });

    await user.upload(screen.getByLabelText('Escolher imagem'), image);
    expect(await screen.findByRole('img', { name: 'Imagem anexada' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remover imagem' }));
    expect(screen.queryByRole('img', { name: 'Imagem anexada' })).not.toBeInTheDocument();

    fireEvent.paste(screen.getByRole('textbox', { name: 'Descreva' }), {
      clipboardData: { getData: () => 'texto', items: [{ type: 'image/png', getAsFile: () => image }] },
    });
    expect(screen.queryByRole('img', { name: 'Imagem anexada' })).not.toBeInTheDocument();
    fireEvent.paste(screen.getByRole('textbox', { name: 'Descreva' }), {
      clipboardData: { getData: () => '', items: [{ type: 'text/plain', getAsFile: () => null }] },
    });
    fireEvent.paste(screen.getByRole('textbox', { name: 'Descreva' }), {
      clipboardData: { getData: () => '', items: [{ type: 'image/png', getAsFile: () => image }] },
    });
    expect(await screen.findByRole('img', { name: 'Imagem anexada' })).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'Veja o print');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    expect(await screen.findByRole('heading', { name: 'Relato enviado' })).toBeInTheDocument();
    expect(upload).toHaveBeenCalledWith(image);
    expect(sent[0]?.body.imageId).toBe('9a1b2c3d-0000-4000-8000-000000000001');
  });

  it('says when the image cannot be read, and when it could not go along', async () => {
    const { all } = services({
      reduce: () => Promise.reject(new Error('unreadable')),
    });
    const { user } = open(all);
    await user.upload(screen.getByLabelText('Escolher imagem'), new File(['x'], 'a.heic', { type: 'image/heic' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível ler essa imagem. Tente outra.');
  });

  it('sends the report without the image when the upload fails', async () => {
    const { all, sent } = services({ upload: () => Promise.reject(new Error('503')) });
    const { user } = open(all);
    await user.upload(screen.getByLabelText('Escolher imagem'), new File(['x'], 'a.png', { type: 'image/png' }));
    await screen.findByRole('img', { name: 'Imagem anexada' });
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    expect(await screen.findByText('A imagem não pôde ir junto, mas o relato chegou.')).toBeInTheDocument();
    expect(sent[0]?.body.imageId).toBeNull();
  });

  it('offers no image without a session, and sends without a token', async () => {
    const { all, sent } = services({ token: () => Promise.resolve(null) });
    const { user, onClose } = open(all);
    expect(await screen.findByText('Para anexar uma imagem, entre na sua conta. O relato vai sem ela.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ver tudo o que vai junto' }));
    expect(screen.getByText(/nenhuma: você não entrou/)).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    await user.click(await screen.findByRole('button', { name: 'Voltar ao app' }));
    expect(sent[0]?.token).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });

  it('keeps a report the server could not take, and lets the tester copy it', async () => {
    const copy = vi.fn(() => Promise.resolve());
    const { all, kept } = services({ deliver: () => Promise.resolve({ kind: 'retry' }), copy });
    const { user, onQueued } = open(all);
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'Travou');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));

    expect(await screen.findByRole('heading', { name: 'Guardamos seu relato' })).toBeInTheDocument();
    expect(kept).toHaveLength(1);
    expect(onQueued).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Copiar relato' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Relato copiado.');
    expect(copy).toHaveBeenCalledWith(expect.stringContaining('Travou'));
  });

  it('says when the report could be neither sent nor kept', async () => {
    const { all } = services({
      deliver: () => Promise.resolve({ kind: 'refused' }),
      copy: () => Promise.reject(new Error('denied')),
    });
    const { user, onQueued } = open(all);
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    expect(await screen.findByRole('heading', { name: 'Não foi possível enviar' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copiar relato' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Não foi possível copiar neste navegador.');
    expect(onQueued).not.toHaveBeenCalled();

    const kept = services({ deliver: () => Promise.resolve({ kind: 'retry' }), keep: () => false });
    const second = open(kept.all);
    await second.user.type(screen.getAllByRole('textbox', { name: 'Descreva' })[0] ?? document.body, 'x');
    await second.user.click(screen.getAllByRole('button', { name: 'Enviar relato' })[0] ?? document.body);
    expect(await screen.findAllByRole('heading', { name: 'Não foi possível enviar' })).toHaveLength(2);
  });

  it('cannot be cancelled while sending', async () => {
    let finish: (result: SendResult) => void = () => undefined;
    const { all } = services({
      deliver: () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    });
    const { user, onClose } = open(all);
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    await user.click(await screen.findByRole('button', { name: 'Enviando…' }));
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).not.toHaveBeenCalled();
    finish({ kind: 'stored', reference: 'R-0001' });
    expect(await screen.findByText('R-0001')).toBeInTheDocument();
  });
});
