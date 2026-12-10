import type { ReactNode } from 'react';

import { splitLinks } from '../lib/splitLinks';

interface LinkifiedTextProps {
  readonly text: string;
  readonly className?: string;
}

/**
 * Plain text with its `http` and `https` URLs as links that open in a new tab, with
 * `rel="noopener noreferrer nofollow ugc"`; line breaks are kept (`whitespace-pre-line`). The
 * link's text is the URL itself, so where it leads is always visible.
 */
export function LinkifiedText({ text, className = '' }: LinkifiedTextProps) {
  const nodes: ReactNode[] = splitLinks(text).map((part, index) =>
    part.kind === 'text' ? (
      part.text
    ) : (
      <a
        // The parts never reorder: their place is stable for this text.
        key={`link-${String(index)}`}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer nofollow ugc"
        className="font-semibold break-all underline underline-offset-4"
      >
        {part.href}
        <span className="sr-only"> (abre em nova aba)</span>
      </a>
    ),
  );

  return <p className={`whitespace-pre-line wrap-break-word ${className}`}>{nodes}</p>;
}
