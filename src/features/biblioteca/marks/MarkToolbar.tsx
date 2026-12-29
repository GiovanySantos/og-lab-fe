import type { MarkColor } from '../api/libraryContract';
import { markColors } from '../api/libraryContract';
import { markColorClasses, markColorNames } from './markModel';

interface MarkToolbarProps {
  readonly onColor: (color: MarkColor) => void;
  readonly onNote: () => void;
  readonly onPin: () => void;
  readonly onCopy: () => void;
}

const toolClasses =
  'flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-off-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-og-gold';

/**
 * What a selected passage can become (the canvas «Leitor», state «marcando»): a mark in one of
 * the four colours at once, a note, a pinned topic, or a quotation copied. It stays at the foot
 * of the screen, over the page, in the app's dark colours on every reader theme.
 */
export function MarkToolbar({ onColor, onNote, onPin, onCopy }: MarkToolbarProps) {
  return (
    <div
      role="toolbar"
      aria-label="Trecho selecionado"
      className="fixed inset-x-3 bottom-3 z-20 mx-auto flex max-w-2xl flex-col gap-2 rounded-2xl bg-plant-black p-2 font-body text-off-white shadow-2xl"
    >
      <div className="grid grid-cols-2 gap-1 sm:grid-cols-4">
        {markColors.map((color) => (
          <button
            key={color}
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              onColor(color);
            }}
            className={`${toolClasses} bg-off-white/8`}
          >
            <span aria-hidden="true" className={`size-3.5 rounded-full ${markColorClasses[color].dot}`} />
            {markColorNames[color]}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['Anotar', onNote],
            ['Fixar como tópico', onPin],
            ['Copiar citação', onCopy],
          ] as const
        ).map(([label, action]) => (
          <button
            key={label}
            type="button"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={action}
            className={`${toolClasses} bg-off-white/12`}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
