import { useId } from 'react';

interface UnavailableActionProps {
  readonly label: string;
  /** Says why the action is unavailable and when it comes (NAV-02). */
  readonly note: string;
}

/** An action whose destination does not exist yet: disabled, styled as unavailable, explained in text. */
export function UnavailableAction({ label, note }: UnavailableActionProps) {
  const noteId = useId();

  return (
    <div className="mt-auto pt-6">
      <button
        type="button"
        disabled
        aria-describedby={noteId}
        className="flex min-h-11 w-full items-center justify-center rounded-lg border border-dashed border-green-gray px-4 font-semibold text-green-gray"
      >
        {label}
      </button>
      <p id={noteId} className="mt-2 text-center text-sm text-green-gray">
        {note}
      </p>
    </div>
  );
}
