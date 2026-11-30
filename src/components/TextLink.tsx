import { Link, type LinkProps } from 'react-router';

interface TextLinkProps extends Omit<LinkProps, 'className'> {
  /** Placement only, such as a margin. */
  readonly className?: string;
}

/**
 * A router link that reads as a link: semibold `success-green`, underlined, for a way on that
 * stands on its own line or beside buttons («Ir para a Academia OG», «Limpar busca»). Its box is
 * at least 44 px tall (`min-h-11`), so it is as easy to hit as the buttons around it; it shows
 * the kit's focus ring like every control.
 */
export function TextLink({ className = '', ...rest }: TextLinkProps) {
  return (
    <Link
      {...rest}
      className={`inline-flex min-h-11 items-center rounded-sm font-semibold text-success-green underline underline-offset-4 ${className}`}
    />
  );
}
