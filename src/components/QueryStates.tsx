import { useId } from 'react';

import { Button } from './Button';
import { Panel } from './Panel';

interface ErrorMessageProps {
  readonly children: string;
  /** Without it the message stands alone, for a failure that trying again cannot fix. */
  readonly onRetry?: (() => void) | undefined;
  /** «Tentar novamente» unless the failure asks for another action, such as «Entrar de novo». */
  readonly retryLabel?: string | undefined;
}

/**
 * A failed load with a way to try again (ESTADO-03). The button keeps its short
 * visible name and is described by the message, so two failed sections stay distinct.
 */
export function ErrorMessage({ children, onRetry, retryLabel = 'Tentar novamente' }: ErrorMessageProps) {
  const messageId = useId();

  return (
    <Panel tone="alert" className="flex flex-col items-start gap-4">
      <p id={messageId} role="alert">
        {children}
      </p>
      {onRetry !== undefined && (
        <Button variant="secondary" aria-describedby={messageId} onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </Panel>
  );
}
