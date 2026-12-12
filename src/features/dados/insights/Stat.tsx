/** One number of a tile, on a darker card: its name, the value, and a note under it. */
export function Stat({ name, value, note }: { readonly name: string; readonly value: string; readonly note?: string }) {
  return (
    <div className="flex min-w-0 flex-col rounded-[1.375rem] bg-plant-black/25 px-4 py-2.5">
      <dt className="text-sm font-semibold">{name}</dt>
      <dd className="text-2xl font-bold tabular-nums">{value}</dd>
      {note !== undefined && <dd className="text-sm">{note}</dd>}
    </div>
  );
}
