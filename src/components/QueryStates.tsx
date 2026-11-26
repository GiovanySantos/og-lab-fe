import { useId } from 'react';

import { Button } from './Button';
import { Panel } from './Panel';

interface ErrorMessageProps {
  readonly children: string;
  readonly onRetry: () => void;
}

/**
 * A failed load with a way to try again (ESTADO-03). The button keeps its short
 * visible name and is described by the message, so two failed sections stay distinct.
 */
export function ErrorMessage({ children, onRetry }: ErrorMessageProps) {
  const messageId = useId();

  return (
    <Panel tone="alert" className="flex flex-col items-start gap-4">
      <p id={messageId} role="alert">
        {children}
      </p>
      <Button variant="secondary" aria-describedby={messageId} onClick={onRetry}>
        Tentar novamente
      </Button>
    </Panel>
  );
}
