import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router';

import { ButtonLink } from '../../../components/ButtonLink';
import { IconButton } from '../../../components/IconButton';
import { useLiveSummary } from './api/liveApi';
import type { LiveSummary } from './api/liveContract';
import { spokenStart } from './liveFormat';
import { LiveIcon } from './liveIcons';
import { type LiveNotice, type NoticeMemory, advanceMemory, dismissNotice, loadMemory, saveMemory } from './liveNotices';
import { liveRoomPath } from './liveRoomPath';

/** Where «Ver na Academia» leads: the entrance, which lists the class with its «Lembrar». */
export const academiaPath = '/academia';

interface LiveReminderNoticeProps {
  /**
   * Whether the reader may see the Academia: only then is `GET /academy/live` asked. The shell
   * passes `false` while the area is not published.
   */
  readonly enabled?: boolean;
}

function headingOf(notice: LiveNotice): string {
  if (notice.kind === 'scheduled') {
    return 'Nova aula ao vivo marcada';
  }
  return notice.reason === 'reminder' ? 'Sua aula começou' : 'Uma aula ao vivo começou';
}

/**
 * The live classes' in-app notice, for the app shell (contract, readings chosen 8; no e-mail or
 * push): it reads `GET /academy/live` on mount and every 3 minutes while the tab is visible
 * (`useLiveSummary`, kept 60 seconds) and, when a reminded class opens, shows «Sua aula
 * começou · Entrar na sala»; after «Me avise da próxima», the new class. It sits over the page,
 * at the top on a phone and at the bottom right from `md`, so it moves nothing; its words are
 * also said by a status region present from the first render. Closing it, or entering, puts it
 * away for that class; it is not drawn on the class's own room.
 */
export function LiveReminderNotice({ enabled = true }: LiveReminderNoticeProps) {
  const { data } = useLiveSummary(enabled);
  const { pathname } = useLocation();
  const headingId = useId();
  const [state, setState] = useState<{ readonly read: LiveSummary | undefined; readonly memory: NoticeMemory }>(() => ({
    read: undefined,
    memory: loadMemory(),
  }));

  // A new read moves the memory on, while rendering (React's «storing information from previous renders»).
  if (data !== undefined && data !== state.read) {
    setState({ read: data, memory: advanceMemory(state.memory, data) });
  }

  useEffect(() => {
    saveMemory(state.memory);
  }, [state.memory]);

  const { notice } = state.memory;
  const shown = enabled && notice !== null && !(notice.kind === 'started' && pathname === liveRoomPath(notice.classId)) ? notice : null;
  const dismiss = () => {
    setState((current) => ({ ...current, memory: dismissNotice(current.memory) }));
  };
  const spoken = shown === null ? '' : `${headingOf(shown)}: ${shown.title}.`;

  return (
    <>
      <p role="status" className="sr-only">
        {spoken}
      </p>
      {shown !== null && (
        <section
          aria-labelledby={headingId}
          className="fixed inset-x-3 top-16 z-30 flex items-start gap-3 rounded-[1.75rem] border border-transparent bg-tile-gold p-4 text-tile-dark md:top-auto md:right-6 md:bottom-6 md:left-auto md:w-96"
        >
          <span aria-hidden="true" className="flex size-11 flex-none items-center justify-center rounded-full bg-tile-dark text-og-gold">
            <LiveIcon name="enter" size={22} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h2 id={headingId} className="font-bold">
              {headingOf(shown)}
            </h2>
            <p className="text-sm wrap-break-word">
              {shown.title}
              {shown.kind === 'scheduled' && <> · {spokenStart(shown.startsAt)}</>}
            </p>
            <ButtonLink
              to={shown.kind === 'started' ? liveRoomPath(shown.classId) : academiaPath}
              onClick={dismiss}
              className="self-start"
            >
              {shown.kind === 'started' ? 'Entrar na sala' : 'Ver na Academia'}
            </ButtonLink>
          </div>
          <IconButton label="Fechar aviso" icon={<LiveIcon name="close" />} onClick={dismiss} tooltip="above" />
        </section>
      )}
    </>
  );
}
