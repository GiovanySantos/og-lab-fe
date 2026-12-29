import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import request from '../../../contracts/beta/v1/report.request.json';
import { betaConfigHandlers } from '../../mocks/betaHandlers';
import { server } from '../../test/server';
import type { SendResult } from './betaApi';
import { parseReportBody } from './betaContract';
import { BetaReporter } from './BetaReporter';
import { flushOutbox, keepInOutbox, outboxRetryMs, readOutbox } from './outbox';
import { browserReportServices } from './reportServices';
import { betaSlotsOf, isModal, tabHostOf } from './tabHost';

const report = parseReportBody(request.body);
if (report === null) {
  throw new Error('The contract’s request is not a report');
}

function memory() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

const anyOpenDialog = () => true;

function mount(storage = memory(), deliver: (body: unknown) => Promise<SendResult> = () => Promise.resolve({ kind: 'stored', reference: 'R-0042' })) {
  const bannerHost = document.createElement('div');
  document.body.prepend(bannerHost);
  const services = { ...browserReportServices, token: () => Promise.resolve(null), deliver, facts: () => [] };
  const view = render(<BetaReporter bannerHost={bannerHost} storage={storage} services={services} modal={anyOpenDialog} />);
  return { ...view, bannerHost, storage };
}

afterEach(() => {
  vi.useRealTimers();
});

/** The floating tab; the strip's link has the same name. */
function tab(name = 'Relatar problema'): HTMLElement {
  const found = screen.getAllByRole('button', { name }).find((button) => button.hasAttribute('data-beta-reporter'));
  if (found === undefined) {
    throw new Error(`No tab named ${name}`);
  }
  return found;
}

function noTab(): boolean {
  return screen.queryAllByRole('button').every((button) => !button.hasAttribute('data-beta-reporter'));
}

describe('the closed beta’s reporter', () => {
  it('shows the strip and the tab, and opens the report from either', async () => {
    const user = userEvent.setup();
    const { bannerHost } = mount();
    expect(bannerHost).toHaveTextContent('Beta fechado');
    expect(bannerHost).toHaveTextContent('O OG Lab está em teste com um grupo convidado.');

    expect(tab()).toHaveAttribute('data-beta-tab', 'all');
    await user.click(tab());
    expect(screen.getByRole('heading', { name: 'Relatar um problema' })).toBeInTheDocument();
    expect(noTab()).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    const link = [...bannerHost.querySelectorAll('button')].find((button) => button.textContent === 'Relatar problema');
    await user.click(link ?? bannerHost);
    expect(screen.getByRole('heading', { name: 'Relatar um problema' })).toBeInTheDocument();
  });

  it('puts a «BETA» button in each of the app\'s phone bars, which opens the report, and hides the tab on phones', async () => {
    const user = userEvent.setup();
    const slot = document.createElement('div');
    slot.setAttribute('data-beta-slot', '');
    document.body.append(slot);
    try {
      mount();
      const pill = await screen.findByRole('button', { name: 'Beta fechado: relatar problema' });
      expect(slot).toContainElement(pill);
      expect(tab()).toHaveClass('max-md:hidden');
      expect(tab()).toHaveAttribute('data-beta-tab', 'wide');

      await user.click(pill);
      expect(screen.getByRole('heading', { name: 'Relatar um problema' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Beta fechado: relatar problema' })).not.toBeInTheDocument();
    } finally {
      slot.remove();
    }
  });

  it('keeps the slots empty while a modal dialog holds the tab', () => {
    const slot = document.createElement('div');
    slot.setAttribute('data-beta-slot', '');
    document.body.append(slot);
    const dialog = document.createElement('dialog');
    try {
      expect(betaSlotsOf(document, document.body)).toEqual([slot]);
      expect(betaSlotsOf(document, dialog)).toEqual([]);
    } finally {
      slot.remove();
    }
  });

  it('hides everything once the Worker says the beta is over', async () => {
    server.use(...betaConfigHandlers('off'));
    const { bannerHost } = mount();
    await waitFor(() => {
      expect(noTab()).toBe(true);
    });
    expect(bannerHost).toBeEmptyDOMElement();
  });

  it('stays when the setting cannot be read', async () => {
    server.use(...betaConfigHandlers('on'));
    const { unmount } = mount();
    await act(async () => {
      await Promise.resolve();
    });
    expect(tab()).toBeInTheDocument();
    unmount();
  });

  it('sends the outbox at start, when the network returns and every minute while it holds a report', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const storage = memory();
    keepInOutbox(storage, report);
    let answer: SendResult = { kind: 'retry' };
    const deliver = vi.fn(() => Promise.resolve(answer));
    mount(storage, deliver);

    await waitFor(() => {
      expect(tab('Relatar problema (1 aguardando envio)')).toBeInTheDocument();
    });
    await waitFor(() => {
      expect(deliver).toHaveBeenCalledTimes(1);
    });
    window.dispatchEvent(new Event('online'));
    await waitFor(() => {
      expect(deliver).toHaveBeenCalledTimes(2);
    });
    answer = { kind: 'stored', reference: 'R-0042' };
    await act(async () => {
      await vi.advanceTimersByTimeAsync(outboxRetryMs);
    });
    await waitFor(() => {
      expect(tab()).toBeInTheDocument();
    });
    expect(readOutbox(storage)).toEqual([]);
  });

  it('counts a report queued from the dialog', async () => {
    const user = userEvent.setup();
    mount(memory(), () => Promise.resolve({ kind: 'retry' }));
    await user.click(tab());
    await user.type(screen.getByRole('textbox', { name: 'Descreva' }), 'x');
    await user.click(screen.getByRole('button', { name: 'Enviar relato' }));
    await user.click(await screen.findByRole('button', { name: 'Entendi' }));
    expect(tab('Relatar problema (1 aguardando envio)')).toBeInTheDocument();
  });

  it('moves the tab into the app’s open dialog, which makes the rest of the page inert', async () => {
    mount();
    const dialog = document.createElement('dialog');
    document.body.append(dialog);
    dialog.setAttribute('open', '');
    await waitFor(() => {
      expect(dialog).toContainElement(tab());
    });
    dialog.removeAttribute('open');
    await waitFor(() => {
      expect(dialog).not.toContainElement(tab());
    });
    dialog.remove();
  });
});

describe('the outbox’s flush', () => {
  it('stops at the first report to retry, and drops the ones taken or refused', async () => {
    const storage = memory();
    for (const clientId of ['a', 'b', 'c']) {
      keepInOutbox(storage, { ...report, clientId });
    }
    const answers: SendResult[] = [{ kind: 'stored', reference: 'R-0001' }, { kind: 'refused' }, { kind: 'retry' }];
    const deliver = vi.fn((): Promise<SendResult> => Promise.resolve(answers.shift() ?? { kind: 'retry' }));
    await expect(flushOutbox(storage, deliver, () => Promise.resolve('t'))).resolves.toBe(1);
    expect(deliver).toHaveBeenCalledWith(expect.objectContaining({ clientId: 'a' }), 't');
    await expect(flushOutbox(memory(), deliver)).resolves.toBe(0);
  });

  it('finds the topmost open dialog, never the report’s own', () => {
    const doc = document.implementation.createHTMLDocument();
    doc.body.innerHTML = '<dialog open id="a"></dialog><div data-beta-reporter><dialog open id="b"></dialog></div>';
    expect(tabHostOf(doc, anyOpenDialog).id).toBe('a');
    expect(tabHostOf(doc)).toBe(doc.body);
    const unsupported = {
      matches: (): boolean => {
        throw new SyntaxError(':modal');
      },
    };
    expect(isModal(unsupported)).toBe(true);
  });
});
