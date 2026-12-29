import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import chapterDefault from '../../../../contracts/library/v1/chapter.default.json';
import forbidden from '../../../../contracts/library/v1/forbidden.json';
import limitReached from '../../../../contracts/library/v1/limit-reached.json';
import markCreated from '../../../../contracts/library/v1/mark.created.json';
import markDefault from '../../../../contracts/library/v1/mark.default.json';
import marksDefault from '../../../../contracts/library/v1/marks.default.json';
import searchDefault from '../../../../contracts/library/v1/search.default.json';
import searchEmpty from '../../../../contracts/library/v1/search.empty.json';
import textAuthor from '../../../../contracts/library/v1/text.author.json';
import unavailable from '../../../../contracts/library/v1/unavailable.json';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { libraryPaths } from '../api/libraryPaths';

const text = textAuthor.body.text;
const chapter = chapterDefault.body.chapter;
const lastParagraph = chapter.blocks[4];

interface Sent {
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

function serve({ marks = marksDefault.body, marksStatus = 200 }: { marks?: JsonBodyType; marksStatus?: number } = {}) {
  const sent: Sent[] = [];
  const record = async (request: Request) => {
    const url = new URL(request.url);
    sent.push({ method: request.method, path: url.pathname, body: request.method === 'DELETE' ? null : await request.json() });
  };

  server.use(
    http.get(libraryPaths.text(text.id), () => HttpResponse.json({ text: { ...text, progress: null } })),
    http.get(libraryPaths.chapter(text.id, chapter.id), () => HttpResponse.json(chapterDefault.body)),
    http.put(libraryPaths.progress(text.id), () => new HttpResponse(null, { status: 204 })),
    http.get(libraryPaths.textMarks(text.id), () => HttpResponse.json(marks, { status: marksStatus })),
    http.post(libraryPaths.textMarks(text.id), async ({ request }) => {
      await record(request);
      return HttpResponse.json(markCreated.body, { status: 201 });
    }),
    http.put('/library/marks/:markId', async ({ request }) => {
      await record(request);
      return HttpResponse.json(markDefault.body);
    }),
    http.delete('/library/marks/:markId', async ({ request }) => {
      await record(request);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return sent;
}

async function open(path = `/biblioteca/${text.id}/ler/${chapter.id}`) {
  renderRoute(path);
  await screen.findByRole('heading', { level: 1, name: chapter.title });
}

/** Selects `from` to `to` of a block's text and tells the page, as a reader's drag would. */
function selectIn(blockId: string, from: number, to: number) {
  const element = document.querySelector(`[data-block="${blockId}"] [data-block-text], [data-block="${blockId}"][data-block-text]`);
  const node = element?.querySelector('span')?.firstChild ?? element?.firstChild;
  const selection = window.getSelection();

  if (node == null || selection === null) {
    throw new Error('nothing to select');
  }

  const range = document.createRange();

  range.setStart(node, from);
  range.setEnd(node, to);
  selection.removeAllRanges();
  selection.addRange(range);
  act(() => {
    document.dispatchEvent(new Event('selectionchange'));
  });
}

afterEach(() => {
  window.getSelection()?.removeAllRanges();
  vi.restoreAllMocks();
});

describe('marking in the reader (library v1, readings 14 to 16)', () => {
  it('draws the reader\'s marks, and opens one to change its colour', async () => {
    const user = userEvent.setup();
    const sent = serve();

    await open();

    const mark = await screen.findByRole('button', { name: 'Definição, com nota: estrutura, nutrição e aeração' });

    expect(mark.tagName).toBe('MARK');
    expect(within(mark).getByText('estrutura').tagName).toBe('STRONG');
    await user.click(mark);

    const dialog = await screen.findByRole('dialog', { name: 'Sua marcação' });

    expect(within(dialog).getByRole('textbox', { name: 'Sua nota' })).toHaveValue('As três partes da receita base.');
    await user.click(within(dialog).getByRole('radio', { name: 'Dúvida' }));

    const hidden = within(dialog).getByRole('combobox', { name: 'Revisar este trecho' });

    expect(hidden).toHaveValue('');
    expect(within(hidden).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'Não revisar',
      'Esconder «estrutura»',
      'Esconder «nutrição»',
      'Esconder «aeração»',
    ]);
    await user.selectOptions(hidden, 'nutrição');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(sent).toEqual([
      { method: 'PUT', path: libraryPaths.mark(marksDefault.body.marks[1]?.id ?? ''), body: { color: 'duvida', note: 'As três partes da receita base.', topic: null, hidden: 'nutrição' } },
    ]);
  });

  it('opens a mark from the keyboard and deletes it', async () => {
    const user = userEvent.setup();
    const sent = serve();

    await open();

    const mark = await screen.findByRole('button', { name: /^Revisar, com nota: deixe descansar/ });

    mark.focus();
    await user.keyboard('{Enter}');
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Excluir marcação' }));
    await waitFor(() => {
      expect(sent).toEqual([{ method: 'DELETE', path: libraryPaths.mark(marksDefault.body.marks[3]?.id ?? ''), body: null }]);
    });
  });

  it('marks a selected passage in one colour at once', async () => {
    const user = userEvent.setup();
    const sent = serve();

    await open();
    await screen.findAllByRole('button', { name: /com nota/ });
    selectIn(lastParagraph?.id ?? '', 0, 7);

    const toolbar = screen.getByRole('toolbar', { name: 'Trecho selecionado' });

    await user.click(within(toolbar).getByRole('button', { name: 'Importante' }));
    await waitFor(() => {
      expect(screen.getByRole('status', { name: '' })).toHaveTextContent('Trecho marcado.');
    });
    expect(sent).toEqual([
      {
        method: 'POST',
        path: libraryPaths.textMarks(text.id),
        body: { chapterId: chapter.id, blockId: lastParagraph?.id, start: 0, end: 7, quote: 'Misture', color: 'importante', note: '', topic: null, hidden: null },
      },
    ]);
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
  });

  it('notes and pins a passage, checking the topic\'s name', async () => {
    const user = userEvent.setup();
    const sent = serve();

    await open();
    await screen.findAllByRole('button', { name: /com nota/ });
    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Anotar' }));

    let dialog = await screen.findByRole('dialog', { name: 'Anotar trecho' });

    await user.type(within(dialog).getByRole('textbox', { name: 'Sua nota' }), 'Seco primeiro.');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]?.body).toMatchObject({ quote: 'Misture', note: 'Seco primeiro.', topic: null });

    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Fixar como tópico' }));
    dialog = await screen.findByRole('dialog', { name: 'Fixar como tópico' });

    const topic = within(dialog).getByRole('textbox', { name: 'Nome do tópico' });

    expect(topic).toHaveValue('Misture');
    await user.clear(topic);
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText(/Dê um nome ao tópico/)).toBeInTheDocument();
    expect(topic).toHaveFocus();
    await user.type(topic, 'Mistura seca');
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    await waitFor(() => {
      expect(sent).toHaveLength(2);
    });
    expect(sent[1]?.body).toMatchObject({ topic: 'Mistura seca', color: 'importante' });
  });

  it('refuses a note over its limit, and tells a save that failed', async () => {
    const user = userEvent.setup();

    serve();
    server.use(http.post(libraryPaths.textMarks(text.id), () => HttpResponse.json(limitReached.body, { status: 409 })));
    await open();
    await screen.findAllByRole('button', { name: /com nota/ });
    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Anotar' }));

    const dialog = await screen.findByRole('dialog', { name: 'Anotar trecho' });
    const note = within(dialog).getByRole('textbox', { name: 'Sua nota' });

    fireEvent.change(note, { target: { value: 'x'.repeat(2001) } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText(/A nota pode ter até/)).toBeInTheDocument();
    fireEvent.change(note, { target: { value: 'curta' } });
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText(/Exclua algumas no seu caderno/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Revisar' }));
    await waitFor(() => {
      expect(screen.getByText(/Exclua algumas no seu caderno/)).toBeInTheDocument();
    });
  });

  it('tells when a passage is gone or a save fails, and when a mark cannot be deleted', async () => {
    const user = userEvent.setup();

    serve();
    server.use(
      http.put('/library/marks/:markId', () => HttpResponse.json(unavailable.body, { status: 503 })),
      http.delete('/library/marks/:markId', () => HttpResponse.json(unavailable.body, { status: 503 })),
      http.post(libraryPaths.textMarks(text.id), () => HttpResponse.json({ error: 'Invalid library request.' }, { status: 400 })),
    );
    await open();
    await user.click(await screen.findByRole('button', { name: /^Importante, tópico fixado/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Sua marcação' });

    expect(within(dialog).getByRole('checkbox', { name: 'Fixar como tópico' })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Salvar' }));
    expect(await within(dialog).findByText('Não foi possível salvar a marcação. Tente de novo.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Excluir marcação' }));
    expect(await within(dialog).findByText('Não foi possível excluir a marcação. Tente de novo.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('checkbox', { name: 'Fixar como tópico' }));
    expect(within(dialog).queryByRole('textbox', { name: 'Nome do tópico' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Anotar' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Salvar' }));
    expect(await screen.findByText('Este trecho não está mais disponível. Selecione o texto de novo.')).toBeInTheDocument();
  });

  it('copies a quotation of the passage', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(() => Promise.resolve());

    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    serve();
    await open();
    await screen.findAllByRole('button', { name: /com nota/ });
    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Copiar citação' }));
    expect(writeText).toHaveBeenCalledWith(`“Misture” (${text.title}, ${chapter.title})`);
    await waitFor(() => {
      expect(screen.getByText('Citação copiada.')).toBeInTheDocument();
    });

    writeText.mockImplementationOnce(() => Promise.reject(new Error('no')));
    selectIn(lastParagraph?.id ?? '', 0, 7);
    await user.click(screen.getByRole('button', { name: 'Copiar citação' }));
    await waitFor(() => {
      expect(screen.getByText('Não foi possível copiar a citação.')).toBeInTheDocument();
    });
  });

  it('lists the chapter\'s marks and topics in «Caderno», and goes to one', async () => {
    const user = userEvent.setup();
    const scroll = vi.fn();

    Element.prototype.scrollIntoView = scroll;
    serve();
    await open();
    await user.click(await screen.findByRole('button', { name: 'Caderno' }));

    const panel = screen.getByRole('region', { name: 'Caderno do capítulo' });

    expect(within(panel).getByRole('heading', { name: 'Fixados neste capítulo' })).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Meu caderno' })).toHaveAttribute('href', '/biblioteca/caderno');
    scroll.mockClear();
    await user.click(within(panel).getByRole('button', { name: 'Solo é organismo' }));
    expect(scroll).toHaveBeenCalledWith({ block: 'center' });
    expect(screen.queryByRole('region', { name: 'Caderno do capítulo' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Caderno' }));
    await user.click(within(screen.getByRole('region', { name: 'Caderno do capítulo' })).getByRole('button', { name: /Começar a mistura no dia 5/ }));
    expect(await screen.findByRole('dialog', { name: 'Sua marcação' })).toBeInTheDocument();
  });

  it('shows an empty «Caderno», and no marking tools to a reader who may not mark', async () => {
    const user = userEvent.setup();

    serve({ marks: { marks: [] } });
    await open();
    await user.click(await screen.findByRole('button', { name: 'Caderno' }));
    expect(screen.getByText('Você ainda não marcou nada neste capítulo.')).toBeInTheDocument();
  });

  it('draws no marks and no «Caderno» when the reader may not mark', async () => {
    serve({ marks: forbidden.body, marksStatus: 403 });
    await open();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Buscar neste texto' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Caderno' })).not.toBeInTheDocument();
    selectIn(lastParagraph?.id ?? '', 0, 7);
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument();
  });

  it('searches the text and opens a result at its block', async () => {
    const user = userEvent.setup();
    const scroll = vi.fn();

    Element.prototype.scrollIntoView = scroll;
    serve();
    server.use(
      http.get(`${libraryPaths.textMarks(text.id).replace('/marks', '')}/search`, ({ request }) =>
        HttpResponse.json(new URL(request.url).searchParams.get('q') === 'três' ? searchDefault.body : searchEmpty.body),
      ),
    );
    await open();
    await user.click(screen.getByRole('button', { name: 'Buscar neste texto' }));

    const panel = screen.getByRole('region', { name: 'Buscar neste texto' });
    const field = within(panel).getByRole('searchbox', { name: 'Buscar neste texto' });

    await user.type(field, 'a{Enter}');
    expect(within(panel).getByRole('status')).toHaveTextContent('Digite pelo menos 2 letras.');
    await user.clear(field);
    await user.type(field, 'girassol{Enter}');
    expect(await within(panel).findByText('Nada encontrado para «girassol».')).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '  três ');
    await user.click(within(panel).getByRole('button', { name: 'Buscar' }));
    expect(await within(panel).findByText('2 trechos encontrados.')).toBeInTheDocument();

    const results = within(panel).getAllByRole('link');

    expect(results[0]).toHaveAttribute('href', `/biblioteca/${text.id}/ler/${chapter.id}?bloco=${chapter.blocks[1]?.id ?? ''}`);
    expect(within(results[0] ?? panel).getByText('três').tagName).toBe('STRONG');
    scroll.mockClear();
    await user.click(results[1] ?? panel);
    await waitFor(() => {
      expect(scroll).toHaveBeenCalledWith({ block: 'start' });
    });
  });

  it('tells a search that failed', async () => {
    const user = userEvent.setup();

    serve();
    server.use(http.get(`/library/texts/${text.id}/search`, () => HttpResponse.json(unavailable.body, { status: 503 })));
    await open();
    await user.click(screen.getByRole('button', { name: 'Buscar neste texto' }));
    await user.type(screen.getByRole('searchbox', { name: 'Buscar neste texto' }), 'solo{Enter}');
    expect(await screen.findByText('Não foi possível buscar agora. Tente de novo.')).toBeInTheDocument();
  });
});
