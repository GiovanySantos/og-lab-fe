import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';

import { PageTitle } from '../../components/PageTitle';
import { ToastProvider } from '../../components/Toast';
import { usePhoneFullScreen } from '../../lib/phoneFullScreen';
import { useDebouncedSearch } from '../../lib/useDebounced';
import { useMediaQuery } from '../../lib/useMediaQuery';
import { type DiaryScope, listedDiaries, useDiary, useDiaryList } from './api/diariesApi';
import { NewDiaryDialog } from './DiaryDialogs';
import { DiaryList } from './DiaryList';
import { DiaryPanel } from './DiaryPanel';
import { diariesPath, diaryPath } from './diaryPaths';


/** The side-by-side layout, from `md` (48rem), as the shell's. */
const wideQuery = '(min-width: 48rem)';

/**
 * Diários (docs/specs/diaries.md; layout approved by the owner on 2026-12-11): from `md` the list
 * (five columns) and the open diary (seven) side by side, as tall as the window, with no page
 * scroll; `/diarios` opens the list's first diary there. Below `md` the list and the diary are
 * separate screens, `/diarios` and `/diarios/:id`, and the open diary holds the whole window,
 * over the shell's bars (owner, 2026-12-28), its feed scrolling inside it.
 */
export function DiariesPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const wide = useMediaQuery(wideQuery, true);
  const [scope, setScope] = useState<DiaryScope>('all');
  const [search, setSearch] = useState('');
  const query = useDebouncedSearch(search);
  const [creating, setCreating] = useState(false);
  const newDiaryRef = useRef<HTMLButtonElement>(null);
  const list = useDiaryList(scope, query);
  const first = listedDiaries(list.data)[0];
  const open = useDiary(id);

  // From `md`, `/diarios` shows the list's first diary beside it.
  useEffect(() => {
    if (wide && id === undefined && first !== undefined) {
      void navigate(diaryPath(first.id), { replace: true });
    }
  }, [wide, id, first, navigate]);

  const title = id !== undefined && open.data !== undefined ? `${open.data.title} · Diários · OGLAB` : 'Diários · OGLAB';
  const showList = wide || id === undefined;
  const showDiary = wide || id !== undefined;
  usePhoneFullScreen(!wide && id !== undefined);

  return (
    <ToastProvider>
      <title>{title}</title>
      <PageTitle className="sr-only" focusPath={wide ? diariesPath : (id ?? diariesPath)}>
        Diários
      </PageTitle>
      <div className="mt-1 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
        {showList && (
          <DiaryList
            scope={scope}
            onScope={setScope}
            search={search}
            onSearch={setSearch}
            query={query}
            selectedId={wide ? id : undefined}
            onNewDiary={() => {
              setCreating(true);
            }}
            newDiaryRef={newDiaryRef}
            className="md:col-span-5 md:min-h-0"
          />
        )}
        {showDiary && (
          <DiaryPanel
            id={id}
            standalone={!wide}
            onDeleted={() => {
              void navigate(diariesPath, { replace: true });
            }}
            className="md:col-span-7 md:min-h-0"
          />
        )}
      </div>
      {creating && (
        <NewDiaryDialog
          onClose={() => {
            setCreating(false);
          }}
          onCreated={(created) => {
            setCreating(false);
            void navigate(diaryPath(created.id));
          }}
        />
      )}
    </ToastProvider>
  );
}
