import { Link } from 'react-router';

import type { Mark } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { markColorClasses, markColorNames } from './markModel';

interface ChapterMarksProps {
  readonly marks: readonly Mark[];
  readonly mutedClass: string;
  readonly onGo: (mark: Mark) => void;
  readonly onOpen: (mark: Mark) => void;
}

const rowClasses = 'flex min-h-11 w-full cursor-pointer flex-col items-start gap-1 rounded-xl px-3 py-2 text-left hover:bg-current/10';

/**
 * The reader's «Caderno» of this chapter (the canvas «Leitor»): its pinned topics first, then
 * every mark in reading order with its note. Only the reader sees it (library v1, reading 14).
 */
export function ChapterMarks({ marks, mutedClass, onGo, onOpen }: ChapterMarksProps) {
  const pinned = marks.filter((mark) => mark.topic !== null);

  return (
    <section aria-label="Caderno do capítulo" className="mx-auto flex max-h-[60dvh] max-w-5xl flex-col gap-3 overflow-y-auto px-4 pb-3">
      <p className={`text-sm ${mutedClass}`}>
        Só você vê. Selecione um trecho para marcar, anotar ou fixar como tópico.{' '}
        <Link to={bibliotecaPaths.notebook} className="font-semibold underline underline-offset-4">
          Meu caderno
        </Link>
      </p>
      {pinned.length > 0 && (
        <div>
          <h2 className="text-xs font-bold tracking-wide uppercase">Fixados neste capítulo</h2>
          <ul className="mt-1 flex flex-col">
            {pinned.map((mark) => (
              <li key={mark.id}>
                <button
                  type="button"
                  onClick={() => {
                    onGo(mark);
                  }}
                  className={`${rowClasses} flex-row items-center`}
                >
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-none text-og-gold">
                    <path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v8" />
                  </svg>
                  {mark.topic}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <h2 className="text-xs font-bold tracking-wide uppercase">Marcações</h2>
        {marks.length === 0 ? (
          <p className={`mt-1 text-sm ${mutedClass}`}>Você ainda não marcou nada neste capítulo.</p>
        ) : (
          <ul className="mt-1 flex flex-col gap-1">
            {marks.map((mark) => (
              <li key={mark.id} className="rounded-xl bg-current/5">
                <button
                  type="button"
                  onClick={() => {
                    onOpen(mark);
                  }}
                  className={rowClasses}
                >
                  <span className="flex items-center gap-2 text-xs font-bold tracking-wide uppercase">
                    <span aria-hidden="true" className={`size-2.5 rounded-full ${markColorClasses[mark.color].dot}`} />
                    {markColorNames[mark.color]}
                    {mark.changed && <span className={`font-normal normal-case ${mutedClass}`}>· este trecho mudou</span>}
                  </span>
                  <span className="italic">{`“${mark.quote}”`}</span>
                  {mark.note !== '' && <span className="text-sm whitespace-pre-line">{mark.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
