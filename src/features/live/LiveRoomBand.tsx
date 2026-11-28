import { Button } from '../../components/Button';

interface LiveRoomBandProps {
  readonly status: string;
  readonly onExit: () => void;
}

/**
 * The thin OGLAB band above Client View on a phone or tablet (owner, 2026-11-28): the room's
 * status in its own `role="status"`, since the rest of the page is inert while the room is
 * open, and «Sair da sala». It sits outside the inert content, beside the frame.
 */
export function LiveRoomBand({ status, onExit }: LiveRoomBandProps) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 bg-oglab-green px-4 py-1">
      <p role="status" className="text-sm text-off-white">
        {status}
      </p>
      <Button variant="bar" className="shrink-0" onClick={onExit}>
        Sair da sala
      </Button>
    </div>
  );
}
