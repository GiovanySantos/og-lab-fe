import { useId } from 'react';

import { Button } from './Button';
import { Panel } from './Panel';

interface ErrorMessageProps {
  readonly children: string;
  /** Without it the message stands alone, for a failure that trying again cannot fix. */
  readonly onRetry?: (() => void) | undefined;
  /** «Tentar novamente» unless the failure asks for another action. */
  readonly retryLabel?: string | undefined;
  /** Placement only, such as `self-stretch` inside a column that does not stretch its items. */
  readonly className?: string;
}

/**
 * A failed load with a way to try again (ESTADO-03). The button keeps its short
 * visible name and is described by the message, so two failed sections stay distinct.
 */
export function ErrorMessage({
  children,
  onRetry,
  retryLabel = 'Tentar novamente',
  className = '',
}: ErrorMessageProps) {
  const messageId = useId();

  return (
    <Panel tone="alert" className={`flex flex-col items-start gap-4 ${className}`}>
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
