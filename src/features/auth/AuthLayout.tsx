import type { ReactNode } from 'react';

import { BrandMark } from '../../components/BrandMark';
import { Panel } from '../../components/Panel';

interface AuthLayoutProps {
  readonly children: ReactNode;
}

/**
 * The screens without the top bar (owner, 2026-11-28): the login page, and the guard of every
 * private page while the session is being restored. One `main` holding a centred panel that
 * starts with the logo.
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
 * height (250 px without errors), so the centred panel does not jump when the form replaces it.
 */
export function RestoringStatus() {
  return (
    <div className="mt-8 min-h-62.5">
      <p role="status" className="text-green-gray">
        Verificando acesso…
      </p>
    </div>
  );
}
