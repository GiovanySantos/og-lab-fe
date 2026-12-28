import { afterEach, describe, expect, it, vi } from 'vitest';

import { clip, journalEntries, redact, journalLimit, journalStorageKey, note, requestLine, resetJournal, startJournal, templateOf } from './journal';

function memory(initial: string | null = null) {
  const values = new Map<string, string>();
  if (initial !== null) {
    values.set(journalStorageKey, initial);
  }
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
    values,
  };
}

function standIn(fetcher: typeof fetch, storage = memory()) {
  const events = new EventTarget();
  const ticks: (() => void)[] = [];
  const timeouts: (() => void)[] = [];
  const target = {
    location: { pathname: '/inicio', origin: 'https://oglab.app.br' },
    document,
    sessionStorage: storage,
    addEventListener: (type: string, listener: (event: Event) => void) => {
      events.addEventListener(type, listener);
    },
    setInterval: (handler: () => void) => {
      ticks.push(handler);
      return ticks.length;
    },
    setTimeout: (handler: () => void) => {
      timeouts.push(handler);
      return timeouts.length;
    },
    fetch: fetcher,
  };
  return { target, events, ticks, timeouts, storage };
}

afterEach(() => {
  resetJournal(null);
  document.body.innerHTML = '';
});

describe('the journal', () => {
  it('clips text, keeps templates and writes request lines', () => {
    expect(clip(' a\n\tb ')).toBe('a b');
    expect(clip('abcdef', 4)).toBe('abc…');
    expect(templateOf('/diarios/3f8e2a10/Ana?x=1')).toBe('/diarios/:id/:id');
    expect(requestLine('GET', '/diaries', 503, 28, 'id-1')).toBe('GET /diaries → 503 em 28 ms (id-1)');
    expect(requestLine('GET', '/diaries', 200, 3, null)).toBe('GET /diaries → 200 em 3 ms');
  });

  it('keeps the newest steps of the last day across a reload', () => {
    let now = 0;
    const storage = memory();
    resetJournal({ sessionStorage: storage }, () => now);
    for (let index = 0; index < journalLimit + 5; index += 1) {
      note('tap', String(index));
    }
    expect(journalEntries()).toHaveLength(journalLimit);
    now = 90_000_000;
    note('page', '/inicio');
    expect(journalEntries()).toEqual([{ time: now, kind: 'page', text: '/inicio', bad: false }]);

    resetJournal({ sessionStorage: storage }, () => now);
    expect(journalEntries()).toHaveLength(1);
  });

  it('reads nothing from a broken store and survives one that refuses to write', () => {
    resetJournal({ sessionStorage: memory('{') });
    expect(journalEntries()).toEqual([]);
    resetJournal({ sessionStorage: memory('{"a":1}') });
    expect(journalEntries()).toEqual([]);
    resetJournal({ sessionStorage: memory(JSON.stringify([{ time: 1, kind: 'tap', text: 'a', bad: false }, { time: 1 }, 3])) });
    expect(journalEntries()).toHaveLength(1);
    resetJournal({
      sessionStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('full');
        },
      },
    });
    note('tap', 'still kept in memory');
    expect(journalEntries()).toHaveLength(1);
  });

  it('records pages, taps, errors, the network, leaving the app and what the screen said', async () => {
    const { target, events, ticks } = standIn(vi.fn<typeof fetch>());
    startJournal(target, () => 1);
    target.location.pathname = '/diarios/3f8e';
    ticks.forEach((tick) => {
      tick();
    });
    ticks.forEach((tick) => {
      tick();
    });

    document.body.innerHTML = '<button>Entrar</button><a aria-label="Perfil">x</a><span>no</span><div data-beta-reporter><button>Enviar relato</button></div>';
    for (const element of document.body.querySelectorAll('button, a, span')) {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    }
    document.dispatchEvent(new MouseEvent('click'));

    const error = new Event('error');
    Object.defineProperty(error, 'error', { value: new TypeError('x is undefined') });
    events.dispatchEvent(error);
    events.dispatchEvent(new Event('error'));
    const rejection = new Event('unhandledrejection');
    Object.defineProperty(rejection, 'reason', { value: new RangeError('bad') });
    events.dispatchEvent(rejection);
    events.dispatchEvent(new Event('unhandledrejection'));
    events.dispatchEvent(new Event('offline'));
    events.dispatchEvent(new Event('online'));
    document.dispatchEvent(new Event('visibilitychange'));

    const alert = document.createElement('p');
    alert.setAttribute('role', 'alert');
    alert.textContent = 'Não foi possível carregar.';
    document.body.append(alert);
    const dialog = document.createElement('dialog');
    dialog.setAttribute('open', '');
    dialog.innerHTML = '<h2>Novo diário</h2>';
    document.body.append(dialog);
    await vi.waitFor(() => {
      expect(journalEntries().filter((entry) => entry.kind === 'notice')).toHaveLength(2);
    });
    alert.append(' ');
    await Promise.resolve();

    expect(journalEntries().map(({ kind, text, bad }) => [kind, text, bad])).toEqual([
      ['page', '/inicio', false],
      ['page', '/diarios/:id', false],
      ['tap', 'Entrar', false],
      ['tap', 'Perfil', false],
      ['error', 'TypeError: x is undefined', true],
      ['error', 'Error: erro sem detalhes', true],
      ['error', 'RangeError: bad (promessa)', true],
      ['error', 'NonError: promessa rejeitada', true],
      ['network', 'ficou off-line', true],
      ['network', 'voltou a ficar on-line', false],
      ['visibility', 'voltou para o app', false],
      ['notice', 'Não foi possível carregar.', true],
      ['notice', 'janela «Novo diário»', false],
    ]);
  });

  it('records the app’s requests with their status and id, never the beta’s own', async () => {
    const fetcher = vi.fn<typeof fetch>((input) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.includes('fail')) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return Promise.resolve(new Response(null, { status: url.includes('diaries') ? 503 : 200, headers: url.includes('diaries') ? { 'x-request-id': 'r1' } : {} }));
    });
    const { target } = standIn(fetcher);
    let now = 0;
    startJournal(target, () => (now += 5));

    await target.fetch('/diaries?q=ana', { method: 'post' });
    await target.fetch(new Request('https://oglab.app.br/home'));
    await target.fetch('https://cdn.example.com/a.js');
    await target.fetch('/beta/reports', { method: 'POST' });
    await expect(target.fetch('/fail')).rejects.toThrow('Failed to fetch');

    expect(journalEntries().filter((entry) => entry.kind === 'request').map(({ text, bad }) => [text, bad])).toEqual([
      ['POST /diaries → 503 em 5 ms (r1)', true],
      ['GET /home → 200 em 5 ms', false],
      ['GET cdn.example.com → 200 em 5 ms', false],
      ['GET /fail → sem resposta (TypeError)', true],
    ]);
    expect(fetcher).toHaveBeenCalledTimes(5);
  });

  it('leaves out the requests a reload cancels and the ones the app aborts', async () => {
    const fetcher = vi.fn<typeof fetch>((input) =>
      Promise.reject((typeof input === 'string' ? input : '').includes('abort') ? new DOMException('aborted', 'AbortError') : new TypeError('Failed to fetch')),
    );
    const { target, events, timeouts } = standIn(fetcher);
    startJournal(target, () => 0);

    await expect(target.fetch('/admin/abort')).rejects.toThrow('aborted');
    events.dispatchEvent(new Event('beforeunload'));
    await expect(target.fetch('/admin/reports')).rejects.toThrow('Failed to fetch');
    expect(journalEntries().filter((entry) => entry.kind === 'request')).toEqual([]);

    // The page stayed (another handler kept it): failures count again.
    timeouts.forEach((timeout) => {
      timeout();
    });
    await expect(target.fetch('/admin/reports')).rejects.toThrow('Failed to fetch');
    expect(journalEntries().filter((entry) => entry.kind === 'request').map((entry) => entry.text)).toEqual([
      'GET /admin/reports → sem resposta (TypeError)',
    ]);
  });

  it('never keeps an e-mail address', () => {
    resetJournal(null);
    note('tap', 'Ana Souza ana.souza+oglab@example.com.br · admin');
    note('notice', 'Enviamos o link para bruno@example.com.');
    expect(journalEntries().map((entry) => entry.text)).toEqual(['Ana Souza [e-mail] · admin', 'Enviamos o link para [e-mail].']);
    expect(redact('@aninha e 3 pessoas')).toBe('@aninha e 3 pessoas');
  });
});
