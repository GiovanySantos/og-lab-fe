import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { PageTitle } from '../../../components/PageTitle';
import { useDebouncedSearch } from '../../../lib/useDebounced';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { listedPublicDiaries, usePublicDiary, usePublicDiaryList } from './publicDiariesApi';
import { PublicDiaryList } from './PublicDiaryList';
import { PublicDiaryPanel } from './PublicDiaryPanel';
import { publicDiariesPath, publicDiaryPath } from './publicPaths';

/** The side-by-side layout, from `md` (48rem), as the members' page. */
const wideQuery = '(min-width: 48rem)';

/**
 * The public diaries (docs/specs/diaries.md, «Public diaries»; owner, 2026-12-11): the members'
 * Diários page with everything else taken away. From `md` the list (five columns) and the open
 * diary (seven) side by side, as tall as the window; `/public/diaries` opens the list's first
 * diary there. Below `md` the list and the diary are separate screens. A visitor only reads, and
 * the only links move between the list and a diary.
 */
export function PublicDiariesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery(wideQuery, true);
  const [search, setSearch] = useState('');
  const query = useDebouncedSearch(search);
  const first = listedPublicDiaries(usePublicDiaryList(query).data)[0];
  const open = usePublicDiary(id);

  useEffect(() => {
    if (wide && id === undefined && first !== undefined) {
      void navigate(publicDiaryPath(first.id), { replace: true });
    }
  }, [wide, id, first, navigate]);

  const title =
    id !== undefined && open.data !== undefined ? `${open.data.title} · Diários públicos · OGLAB` : 'Diários públicos · OGLAB';
  const showList = wide || id === undefined;
  const showDiary = wide || id !== undefined;

  return (
    <>
      <title>{title}</title>
      <PageTitle className="sr-only" focusPath={wide ? publicDiariesPath : (id ?? publicDiariesPath)}>
        Diários públicos
      </PageTitle>
      <div className="mt-4 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        {showList && (
          <PublicDiaryList
            search={search}
            onSearch={setSearch}
            query={query}
            selectedId={wide ? id : undefined}
            className="md:col-span-5 md:min-h-0"
          />
        )}
        {showDiary && (
          // Below `md` the diary fills the window under the banner: 16 or 24 px above the
          // banner's 56, 16 between, 16 under.
          <PublicDiaryPanel
            id={id}
            standalone={!wide}
            className="[--public-chrome:6.5rem] max-md:h-[calc(100dvh-var(--public-chrome))] sm:[--public-chrome:7rem] md:col-span-7 md:min-h-0"
          />
        )}
      </div>
    </>
  );
}
