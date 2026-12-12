import { Link } from 'react-router';

/** The way back of an inner screen, inside its first tile. */
export function TileBackLink({ to, children }: { readonly to: string; readonly children: string }) {
  return (
    <Link to={to} className="inline-flex min-h-7 items-center gap-2 self-start rounded-sm text-back font-semibold">
      <span aria-hidden="true">←</span>
      {children}
    </Link>
  );
}
