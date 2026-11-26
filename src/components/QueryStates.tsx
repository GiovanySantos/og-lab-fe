interface MessageProps {
  readonly children: string;
}

export function LoadingMessage({ children }: MessageProps) {
  return (
    <p role="status" className="text-green-gray">
      {children}
    </p>
  );
}

export function EmptyMessage({ children }: MessageProps) {
  return <p className="text-green-gray">{children}</p>;
}

interface ErrorMessageProps extends MessageProps {
  readonly onRetry: () => void;
}

/** A failed load with a way to try again (ESTADO-03). */
export function ErrorMessage({ children, onRetry }: ErrorMessageProps) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-xl border border-alert-red p-6">
      <p role="alert">{children}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center rounded-lg border border-action-green px-5 font-semibold text-off-white hover:bg-forest-green"
      >
        Tentar novamente
      </button>
    </div>
  );
}
