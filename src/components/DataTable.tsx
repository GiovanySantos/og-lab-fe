import { type ReactNode, useId } from 'react';

interface DataTableProps {
  /** Names the table and the region around it; screen readers only, the page's heading says it. */
  readonly caption: string;
  /** The column headers, in order. */
  readonly columns: readonly string[];
  /**
   * The table's least width; below it the region scrolls sideways (a literal, so Tailwind
   * finds the class).
   */
  readonly minWidth: 'min-w-xl' | 'min-w-3xl';
  /** Placement only, such as a margin. */
  readonly className?: string;
  /** The rows, each with its name in a `th scope="row"` and the other cells in `dataCell`. */
  readonly children: ReactNode;
}

/** A body cell's look: a `forest-green` rule under it, decorative, since the cells carry the meaning. */
export const dataCell = 'border-b border-forest-green py-3 pr-4 align-top';

/**
 * The last cell of a row, usually its actions: the same rule, and only 4 px after it, room for
 * the focus ring (2 px offset, 2 px outline) of a control that fills the cell, which the scroll
 * region would otherwise clip.
 */
export const lastDataCell = 'border-b border-forest-green py-3 pr-1 align-top';

/**
 * A real table (`caption`, `th scope="col"`) inside a focusable region named by the caption,
 * which scrolls sideways when the window is narrower than the table: a data table may scroll
 * at 320 px (WCAG 1.4.10). The headers sit on an `action-green` rule.
 *
 * From `md` the page never scrolls (decisions, 2026-12-10, «No page scroll»): the region takes
 * the height left on the page (it is a flex item of the shell's column) and the rows scroll
 * inside it, under headers that stay in view. It keeps at least about two rows.
 */
export function DataTable({ caption, columns, minWidth, className = '', children }: DataTableProps) {
  const captionId = useId();

  return (
    <div role="region" aria-labelledby={captionId} tabIndex={0} className={`overflow-x-auto rounded-sm md:min-h-28 md:flex-1 md:scroll-inside ${className}`}>
      <table className={`w-full ${minWidth} border-collapse text-left`}>
        <caption id={captionId} className="sr-only">
          {caption}
        </caption>
        <thead>
          <tr className="border-b border-action-green">
            {columns.map((column, index) => (
              <th
                key={column}
                scope="col"
                className={`py-2 font-semibold md:sticky md:top-0 md:z-[1] md:bg-plant-black md:shadow-[inset_0_-1px_0_var(--color-action-green)] ${index < columns.length - 1 ? 'pr-4' : ''}`}
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}
