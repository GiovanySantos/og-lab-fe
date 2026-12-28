import { type ReactNode, useId, useRef, useState } from 'react';

import { BrandMark } from '../../components/BrandMark';
import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { useSession } from './useSession';

interface AuthLayoutProps {
  readonly children: ReactNode;
}

/**
 * The screens without the top bar (owner, 2026-11-28): the login page, `/trocar-senha`, and
 * the guard of every private page while the session is being restored or could not be. One
 * `main` holding a centred panel that starts with the logo. From `md` the page never scrolls
 * (decisions, 2026-12-10, «No page scroll»): the panel is at most the window's height, less a
 * margin, and on a window too short for it its content scrolls inside it.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-[calc(100dvh-var(--beta-h,0px))] items-center justify-center px-4 py-10 md:h-[calc(100dvh-var(--beta-h,0px))] md:min-h-0 md:py-6 short:py-4">
      <Panel className="w-full max-w-md md:max-h-full md:scroll-inside">
        <BrandMark />
        {children}
      </Panel>
    </main>
  );
}

/**
 * Where a restore's state stands: on the login page, in the form's place, keeping the form's
 * height (350 px), so the centred panel does not jump when the form replaces it; in the guard
 * of a private page, which has no form to make room for, about 200 px.
 */
export type RestorePlace = 'login' | 'gate';

const reservedHeight: Readonly<Record<RestorePlace, string>> = {
  login: 'min-h-87.5',
  gate: 'min-h-50',
};

interface RestorePlaceProps {
  readonly place: RestorePlace;
}

/** «Verificando acesso…», text only, where the login form goes or in the guard. */
export function RestoringStatus({ place }: RestorePlaceProps) {
  return (
    <div className={`mt-8 ${reservedHeight[place]}`}>
      <p role="status" className="text-green-gray">
        Verificando acesso…
      </p>
    </div>
  );
}

/**
 * `restoreFailed` (spec «Screens», N2): the app could not tell whether a session exists.
 * «Tentar novamente» asks again and keeps its place, reading «Verificando acesso…» until the
 * answer; a new failure mounts the alert again, so it is read again. «Entrar com e-mail e
 * senha» sends nothing: the login form appears, and a sign-in replaces the cookie that kept
 * failing.
 */
export function RestoreFailedPanel({ place }: RestorePlaceProps) {
  const { retryRestore, abandonRestore } = useSession();
  const messageId = useId();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const retry = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    await retryRestore();
    inFlight.current = false;
    setPending(false);
    setAttempt((count) => count + 1);
  };

  return (
    <div className={`mt-8 flex flex-col gap-4 ${reservedHeight[place]}`}>
      <Panel tone="alert">
        <p key={attempt} id={messageId} role="alert">
          Não foi possível verificar seu acesso agora.
        </p>
      </Panel>
      <Button aria-describedby={messageId} onClick={() => void retry()} className="w-full">
        {pending ? 'Verificando acesso…' : 'Tentar novamente'}
      </Button>
      <Button variant="secondary" onClick={abandonRestore} className="w-full">
        Entrar com e-mail e senha
      </Button>
    </div>
  );
}
