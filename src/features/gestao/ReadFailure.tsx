import type { RefObject } from 'react';

import { ErrorMessage } from '../../components/QueryStates';
import { adminRefusal, noStaffAccessMessage } from './api/adminErrors';

interface ReadFailureProps {
  readonly error: unknown;
  /** «Não foi possível carregar as contas.» */
  readonly message: string;
  /**
   * The heading that takes focus before the read is tried again: the page hides this panel
   * while it reads, so focus would otherwise drop to `<body>`.
   */
  readonly focusRef: RefObject<HTMLElement | null>;
  readonly onRetry: () => void;
}

/**
 * A failed staff read: «Tentar novamente», or, for a 403 `forbidden.json`, «Sua conta não tem
 * acesso à gestão.» alone, since trying again cannot fix it. The page hides it while the read
 * runs again («Carregando…» in its status line) and mounts it anew, with a `key`, on each
 * failure, so the alert is read again.
 */
export function ReadFailure({ error, message, focusRef, onRetry }: ReadFailureProps) {
  if (adminRefusal(error) === 'forbidden') {
    return <ErrorMessage>{noStaffAccessMessage}</ErrorMessage>;
  }

  const retry = () => {
    focusRef.current?.focus();
    onRetry();
  };

  return <ErrorMessage onRetry={retry}>{message}</ErrorMessage>;
}
