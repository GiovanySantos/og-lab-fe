import { type Ref, useEffect, useId, useRef, useState } from 'react';

import { ErrorMessage } from '../../components/QueryStates';
import { turnstileAction } from '../../lib/turnstile';
import { fetchCaptchaSiteKey } from './captchaSiteKey';
import { type TurnstileApi, loadTurnstile } from './turnstile';

/** Turnstile's normal and flexible widgets are at least 300 px wide; below that, the compact one. */
export const compactBelowPx = 300;

export const loadFailedMessage =
  'Não foi possível carregar a verificação de segurança. Confira sua conexão e tente novamente.';
export const challengeFailedMessage = 'A verificação de segurança não funcionou. Tente novamente.';

type WidgetStatus = 'loading' | 'ready' | 'loadFailed' | 'challengeFailed';

interface TurnstileWidgetProps {
  /** The token once the person passed, `null` whenever there is none (expired, reset, failed). */
  readonly onToken: (token: string | null) => void;
  /** Each change resets the widget for a fresh challenge: a token is good for one request only. */
  readonly resetSignal: number;
  /** The group, as a target of programmatic focus when the form is sent without a token. */
  readonly groupRef?: Ref<HTMLDivElement>;
  /** The id of the message that describes the group, when there is one. */
  readonly errorId?: string | undefined;
}

/**
 * Cloudflare Turnstile in managed mode, rendered explicitly into this box, only on «Esqueci minha
 * senha» (docs/decisions.md, 2026-12-09). It fetches the environment's site key, loads the script
 * (`loadTurnstile`) and draws the widget in the dark theme and in Brazilian Portuguese; a failure
 * to load says so in an alert with «Tentar novamente», and so does a challenge that fails.
 */
export function TurnstileWidget({ onToken, resetSignal, groupRef, errorId }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widget = useRef<{ readonly api: TurnstileApi; readonly id: string } | null>(null);
  const onTokenRef = useRef(onToken);
  const [status, setStatus] = useState<WidgetStatus>('loading');
  const [attempt, setAttempt] = useState(0);
  const labelId = useId();

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    const container = containerRef.current;
    const controller = new AbortController();

    if (container === null) {
      return undefined;
    }

    const tokenGone = () => {
      onTokenRef.current(null);
    };

    void (async () => {
      try {
        const sitekey = await fetchCaptchaSiteKey(controller.signal);
        const api = await loadTurnstile();

        if (controller.signal.aborted) {
          return;
        }

        const id = api.render(container, {
          sitekey,
          action: turnstileAction,
          theme: 'dark',
          language: 'pt-br',
          size: container.clientWidth > 0 && container.clientWidth < compactBelowPx ? 'compact' : 'flexible',
          appearance: 'always',
          'refresh-expired': 'auto',
          'response-field': false,
          callback: (token) => {
            setStatus('ready');
            onTokenRef.current(token);
          },
          'expired-callback': tokenGone,
          'timeout-callback': tokenGone,
          'error-callback': () => {
            tokenGone();
            setStatus('challengeFailed');
            // Handled here: Turnstile then logs nothing of its own.
            return true;
          },
        });

        if (typeof id !== 'string') {
          throw new Error('Turnstile rendered no widget');
        }
        widget.current = { api, id };
        setStatus((current) => (current === 'loading' ? 'ready' : current));
      } catch {
        if (!controller.signal.aborted) {
          tokenGone();
          setStatus('loadFailed');
        }
      }
    })();

    return () => {
      controller.abort();
      const rendered = widget.current;
      widget.current = null;
      if (rendered !== null) {
        rendered.api.remove(rendered.id);
      }
    };
  }, [attempt]);

  const firstReset = useRef(true);

  useEffect(() => {
    if (firstReset.current) {
      firstReset.current = false;
      return;
    }
    onTokenRef.current(null);
    const rendered = widget.current;
    if (rendered !== null) {
      rendered.api.reset(rendered.id);
      setStatus('ready');
    }
  }, [resetSignal]);

  const reload = () => {
    setStatus('loading');
    setAttempt((value) => value + 1);
  };

  const retryChallenge = () => {
    const rendered = widget.current;

    if (rendered === null) {
      reload();
      return;
    }
    rendered.api.reset(rendered.id);
    setStatus('ready');
  };

  return (
    <div
      ref={groupRef}
      role="group"
      aria-labelledby={labelId}
      aria-describedby={errorId}
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-sm"
    >
      <p id={labelId} className="font-semibold">
        Verificação de segurança
      </p>
      {/* Turnstile draws its frame here; the box keeps the widget's height so nothing jumps. */}
      <div ref={containerRef} className={status === 'loadFailed' ? 'hidden' : 'min-h-16.25 w-full'} />
      <p role="status" className={status === 'loading' ? 'text-sm text-green-gray' : 'sr-only'}>
        {status === 'loading' ? 'Carregando a verificação…' : ''}
      </p>
      {status === 'loadFailed' && (
        <ErrorMessage key={`load-${String(attempt)}`} onRetry={reload}>
          {loadFailedMessage}
        </ErrorMessage>
      )}
      {status === 'challengeFailed' && <ErrorMessage onRetry={retryChallenge}>{challengeFailedMessage}</ErrorMessage>}
    </div>
  );
}
