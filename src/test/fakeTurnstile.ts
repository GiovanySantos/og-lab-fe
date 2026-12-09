import { act } from '@testing-library/react';

import type { TurnstileApi, TurnstileRenderOptions } from '../features/auth/turnstile';
import { resetTurnstileLoader } from '../features/auth/turnstile';
import { disposeAfterTest } from './disposables';

/** The token Cloudflare's always-passing test key hands out. */
export const fakeTurnstileToken = 'XXXX.DUMMY.TOKEN.XXXX';

/**
 * A stand-in for `window.turnstile`, installed for one test: jsdom runs no third-party script.
 * It records what the page asked for and lets the test pass, fail or expire the challenge.
 */
export function installFakeTurnstile() {
  const rendered: { readonly id: string; readonly container: HTMLElement; readonly options: TurnstileRenderOptions }[] = [];
  const resets: string[] = [];
  const removed: string[] = [];

  const api: TurnstileApi = {
    render(container, options) {
      const id = `widget-${String(rendered.length + 1)}`;
      rendered.push({ id, container, options });
      return id;
    },
    reset(id) {
      resets.push(id);
    },
    remove(id) {
      removed.push(id);
    },
  };

  Reflect.set(window, 'turnstile', api);
  disposeAfterTest({
    dispose() {
      Reflect.deleteProperty(window, 'turnstile');
      resetTurnstileLoader();
    },
  });

  function latest() {
    const widget = rendered.at(-1);
    if (widget === undefined) {
      throw new Error('No Turnstile widget was rendered');
    }
    return widget;
  }

  return {
    rendered,
    resets,
    removed,
    latest,
    /** The person passed: Turnstile hands the page a token. */
    solve(token: string = fakeTurnstileToken) {
      act(() => {
        latest().options.callback(token);
      });
    },
    /** The challenge failed in the widget (Turnstile's `error-callback`). */
    fail(code = '300030') {
      act(() => {
        latest().options['error-callback'](code);
      });
    },
    /** The token ran out before it was sent. */
    expire() {
      act(() => {
        latest().options['expired-callback']();
      });
    },
  };
}
