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
 * `main` holding a centred panel that starts with the logo.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <Panel className="w-full max-w-md">
        <BrandMark />
        {children}
      </Panel>
    </main>
  );
}

/**
 * «Verificando acesso…», text only, where the login form goes. The block keeps the form's
 * height without errors, so the centred panel does not jump when the form replaces it.
 */
export function RestoringStatus() {
  return (
    <div className="mt-8 min-h-87.5">
      <p role="status" className="text-green-gray">
        Verificando acesso…
      </p>
    </div>
  );
}

/**
 * `restoreFailed` (spec «Screens», N2): the app could not tell whether a session exists.
 * «Tentar novamente» asks again and keeps its place, reading «Verificando acesso…» until the
 * answer; a new failure mounts the alert again, so it is read again. «Entrar novamente» sends
 * nothing: the login form appears, and a sign-in replaces the cookie that kept failing.
 */
export function RestoreFailedPanel() {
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
    <div className="mt-8 flex min-h-87.5 flex-col gap-4">
      <Panel tone="alert">
        <p key={attempt} id={messageId} role="alert">
          Não foi possível verificar seu acesso agora.
        </p>
      </Panel>
      <Button aria-describedby={messageId} onClick={() => void retry()} className="w-full">
        {pending ? 'Verificando acesso…' : 'Tentar novamente'}
      </Button>
      <Button variant="secondary" onClick={abandonRestore} className="w-full">
        Entrar novamente
      </Button>
    </div>
  );
}
