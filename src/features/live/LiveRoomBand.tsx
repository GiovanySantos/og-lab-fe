import { Button } from '../../components/Button';

interface LiveRoomBandProps {
  readonly status: string;
  readonly onExit: () => void;
}

/**
 * The thin OGLAB band above Client View on a phone or tablet (owner, 2026-11-28): the room's
 * status in its own `role="status"`, since the rest of the page is inert while the room is
 * open, and «Sair da sala». It sits outside the inert content, beside the frame. When large
 * text leaves the status less than 8rem beside the button, the button wraps under it, so it
 * never leaves the screen (M1); the transparent border shows in forced colours (L1).
 */
export function LiveRoomBand({ status, onExit }: LiveRoomBandProps) {
  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-transparent bg-oglab-green px-4 py-1">
      <p role="status" className="min-w-0 grow basis-32 text-sm text-off-white">
        {status}
      </p>
      <Button variant="bar" className="ml-auto max-w-full" onClick={onExit}>
        Sair da sala
      </Button>
    </div>
  );
}
