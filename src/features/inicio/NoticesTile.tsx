import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { buttonClasses } from '../../components/buttonClasses';
import { ErrorMessage } from '../../components/QueryStates';
import { ReservedMessage } from '../../components/ReservedMessage';
import { Tile, TileEmptyState, TilePlaceholder, TileTitle } from '../../components/Tile';
import { useLiveText } from '../../components/useLiveText';
import { nextExpiry, useNotices, validNotices } from './api/homeApi';
import type { Notice } from './api/homeContract';
import { HomeIcon } from './homeIcons';
import { AllNoticesDialog, DeleteNoticeDialog, NoticeDialog, NoticeFormDialog, NoticeSummaryButton } from './NoticeDialogs';

/** How many notices the tile shows; «Ver todos» lists every one (docs/specs/home.md). */
export const noticesOnTile = 3;

const loadingNoticesMessage = 'Carregando avisos…';
const statusMessages = [loadingNoticesMessage, 'Aviso publicado.', 'Aviso salvo.', 'Aviso excluído.'];

// setTimeout's largest delay; a notice never lasts longer than 24 hours anyway.
const maxTimerMs = 2_147_483_647;

/**
 * The clock the board filters by: it moves when the next notice expires, so a notice whose
 * `expiresAt` passes while the page is open leaves the board without a new reading.
 */
function useExpiryClock(notices: readonly Notice[] | undefined): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const next = nextExpiry(notices ?? [], now);

    if (next === null) {
      return undefined;
    }

    const timer = setTimeout(
      () => {
        setNow(Date.now());
      },
      Math.min(Math.max(next - Date.now(), 0) + 1, maxTimerMs),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [notices, now]);

  return now;
}

type FormState = { readonly mode: 'create' } | { readonly mode: 'edit'; readonly id: string } | null;

interface NoticesTileProps {
  readonly isAdmin: boolean;
  readonly className?: string;
}

/**
 * «Mural de avisos»: the 3 newest valid notices, each opening whole in a dialog, and «Ver todos»
 * for every one. Admins also get «Novo aviso», and «Editar» and «Excluir» on an opened notice.
 */
export function NoticesTile({ isAdmin, className = '' }: NoticesTileProps) {
  const titleId = useId();
  const read = useNotices();
  const now = useExpiryClock(read.data);
  const notices = read.data === undefined ? undefined : validNotices(read.data, now);
  const [listOpen, setListOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [deleting, setDeleting] = useState(false);
  const status = useLiveText();
  const countRef = useRef<HTMLParagraphElement>(null);
  // Where focus goes once an opened notice is deleted: its button is gone.
  const afterDeleteRef = useRef<HTMLElement | null>(null);
  const opened = openId === null ? undefined : notices?.find((notice) => notice.id === openId);
  const editing = form?.mode === 'edit' ? notices?.find((notice) => notice.id === form.id) : undefined;

  const retry = () => {
    document.getElementById(titleId)?.focus();
    void read.refetch();
  };

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <div className="flex flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} icon={<span className="text-og-gold"><HomeIcon name="megaphone" /></span>}>
          Mural de avisos
        </TileTitle>
        {isAdmin &&
          (notices !== undefined ? (
            <Button
              className="ml-auto"
              onClick={() => {
                status.clear();
                setForm({ mode: 'create' });
              }}
            >
              Novo aviso
            </Button>
          ) : (
            // The button's room while the board loads, so the title row never changes.
            <span aria-hidden="true" className={`${buttonClasses('primary', false)} invisible ml-auto`}>
              Novo aviso
            </span>
          ))}
      </div>
      <ReservedMessage
        role="status"
        messages={statusMessages}
        message={notices === undefined && !read.isError ? loadingNoticesMessage : status.text}
        messageClassName="text-sm text-green-gray"
      />
      {/*
        On a phone the board's body keeps the room of three notices and «Ver todos» in every
        state, loading, empty and failed included, so its arrival never moves the tiles under it.
        From `md` the grid sets the board's height whatever it holds, and the notices scroll
        inside the body, «Ver todos» staying under them (decisions, 2026-12-10, «No page scroll»).
      */}
      <div className="flex flex-col gap-2.5 [--notice-row:5.75rem] [--notices-body:calc(3*var(--notice-row)+2*0.5rem+0.625rem+2.875rem)] max-md:min-h-[var(--notices-body)] md:min-h-[var(--notice-row)] md:flex-1">
        {notices === undefined ? (
          read.isError && !read.isFetching ? (
            <ErrorMessage onRetry={retry}>Não foi possível carregar os avisos.</ErrorMessage>
          ) : (
            <div aria-hidden="true" className="flex flex-col gap-2 md:min-h-0 md:overflow-hidden">
              <TilePlaceholder className="h-[var(--notice-row)]" />
              <TilePlaceholder className="h-[var(--notice-row)]" />
              <TilePlaceholder className="h-[var(--notice-row)]" />
            </div>
          )
        ) : notices.length === 0 ? (
          <TileEmptyState
            icon={<span className="text-og-gold"><HomeIcon name="megaphone" /></span>}
            title="Nenhum aviso por enquanto."
            hint="Os avisos da equipe do OG Lab aparecem aqui."
          />
        ) : (
          <>
            <ul className="flex flex-col gap-2 md:min-h-[var(--notice-row)] md:flex-1 md:scroll-inside">
              {notices.slice(0, noticesOnTile).map((notice) => (
                <li key={notice.id}>
                  <NoticeSummaryButton notice={notice} onOpen={setOpenId} />
                </li>
              ))}
            </ul>
            {/* At the board's foot, on the right, where every tile's action sits (owner, 2026-12-11). */}
            <Button
              variant="secondary"
              className="mt-auto self-end"
              onClick={() => {
                setListOpen(true);
              }}
            >
              Ver todos
            </Button>
          </>
        )}
      </div>
      {listOpen && notices !== undefined && (
        <AllNoticesDialog
          notices={notices}
          onOpen={setOpenId}
          countRef={countRef}
          onClose={() => {
            setListOpen(false);
          }}
        />
      )}
      {openId !== null && (
        <NoticeDialog
          notice={opened}
          isAdmin={isAdmin}
          returnFocusRef={afterDeleteRef}
          onClose={() => {
            setOpenId(null);
          }}
          onEdit={() => {
            setForm({ mode: 'edit', id: openId });
          }}
          onDelete={() => {
            setDeleting(true);
          }}
        />
      )}
      {form !== null && (form.mode === 'create' || editing !== undefined) && (
        <NoticeFormDialog
          notice={editing}
          onCancel={() => {
            setForm(null);
          }}
          onSaved={(_notice, created) => {
            setForm(null);
            status.announceLater(created ? 'Aviso publicado.' : 'Aviso salvo.');
          }}
        />
      )}
      {deleting && opened !== undefined && (
        <DeleteNoticeDialog
          notice={opened}
          returnFocusRef={afterDeleteRef}
          onCancel={() => {
            setDeleting(false);
          }}
          onDeleted={() => {
            // Both dialogs close; focus lands on «Ver todos»'s count, or on the tile's title.
            afterDeleteRef.current = listOpen ? countRef.current : document.getElementById(titleId);
            setDeleting(false);
            setOpenId(null);
            status.announceLater('Aviso excluído.');
          }}
        />
      )}
    </Tile>
  );
}
