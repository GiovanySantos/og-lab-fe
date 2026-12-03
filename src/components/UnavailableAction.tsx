import { useId } from 'react';

import { Button, type ButtonVariant } from './Button';

interface UnavailableActionProps {
  readonly label: string;
  /** The look the action will have once it is available. */
  readonly variant?: ButtonVariant;
  /** Says what is coming, in the person's words (NAV-02). */
  readonly note: string;
}

/** An action whose destination does not exist yet: disabled, styled as unavailable, explained in text. */
export function UnavailableAction({ label, variant = 'primary', note }: UnavailableActionProps) {
  const noteId = useId();

  return (
    <div>
      <Button variant={variant} unavailable aria-describedby={noteId} className="w-full">
        {label}
      </Button>
      <p id={noteId} className="mt-2 text-center text-sm text-green-gray">
        {note}
      </p>
    </div>
  );
}
