import type { CourseStatus } from './coursesContract';

/** «Publicado» or «Rascunho», in words; the fill only reinforces them. */
export function StatusChip({ status }: { readonly status: CourseStatus }) {
  return (
    <span
      className={`flex-none rounded-full border border-transparent px-3 py-0.5 text-sm font-semibold ${status === 'published' ? 'bg-success-green text-plant-black' : 'bg-plant-black/40'}`}
    >
      {status === 'published' ? 'Publicado' : 'Rascunho'}
    </span>
  );
}
