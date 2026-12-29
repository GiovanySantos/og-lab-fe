import { type SubmitEvent, useState } from 'react';
import { Link } from 'react-router';

import { useTextSearch } from '../api/libraryApi';
import { type LibraryText, libraryLimits } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { highlightParts } from './searchHighlight';

interface TextSearchProps {
  readonly text: LibraryText;
  readonly mutedClass: string;
  readonly onGo: () => void;
}

/** «Buscar neste texto» (library v1, reading 16): the blocks that hold the words, by chapter, each a link to its place. */
export function TextSearch({ text, mutedClass, onGo }: TextSearchProps) {
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const search = useTextSearch(text.id, query);
  const titleOf = (chapterId: string) => text.chapters.find((chapter) => chapter.id === chapterId)?.title ?? '';

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(Array.from(draft.normalize('NFC').trim().replace(/\s+/g, ' ')).slice(0, libraryLimits.query).join(''));
  };

  let status = '';

  if (query.length > 0 && query.length < libraryLimits.queryMin) {
    status = 'Digite pelo menos 2 letras.';
  } else if (search.isPending && query !== '') {
    status = 'Buscando…';
  } else if (search.isError) {
    status = 'Não foi possível buscar agora. Tente de novo.';
  } else if (search.data !== undefined) {
    status = search.data.length === 0 ? `Nada encontrado para «${query}».` : `${String(search.data.length)} ${search.data.length === 1 ? 'trecho encontrado' : 'trechos encontrados'}.`;
  }

  return (
    <section aria-label="Buscar neste texto" className="mx-auto flex max-h-[60dvh] max-w-5xl flex-col gap-3 overflow-y-auto px-4 pb-3">
      <form role="search" onSubmit={submit} className="flex gap-2">
        <label className="flex min-h-11 flex-1 items-center rounded-xl bg-current/10 px-3">
          <span className="sr-only">Buscar neste texto</span>
          <input
            type="search"
            value={draft}
            onChange={(event) => {
              setDraft(event.currentTarget.value);
            }}
            placeholder="Palavras do texto"
            className="w-full bg-transparent outline-none"
          />
        </label>
        <button type="submit" className="min-h-11 cursor-pointer rounded-xl px-4 font-semibold hover:bg-current/10">
          Buscar
        </button>
      </form>
      <p role="status" className={`text-sm ${mutedClass}`}>
        {status}
      </p>
      {search.data !== undefined && search.data.length > 0 && (
        <ul className="flex flex-col gap-1">
          {search.data.map((result) => (
            <li key={result.blockId}>
              <Link
                to={bibliotecaPaths.read(text.id, result.chapterId, result.blockId)}
                onClick={onGo}
                className="flex flex-col gap-1 rounded-xl px-3 py-2 hover:bg-current/10"
              >
                <span className={`text-xs font-bold tracking-wide uppercase ${mutedClass}`}>{titleOf(result.chapterId)}</span>
                <span>
                  {highlightParts(result.excerpt, query).map((part, index) =>
                    part.hit ? <strong key={index} className="underline underline-offset-4">{part.text}</strong> : <span key={index}>{part.text}</span>,
                  )}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
