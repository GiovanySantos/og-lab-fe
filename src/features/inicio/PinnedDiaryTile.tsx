import { useId } from 'react';
import { Link } from 'react-router';

import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TileTitle } from '../../components/Tile';
import { TextLink } from '../../components/TextLink';
import { DiaryIcon } from '../diarios/diaryIcons';
import { feedMessages, formatDiaryInstant, useDiaryMessages, usePinnedDiary } from '../diarios/api/diariesApi';
import type { Diary } from '../diarios/api/diariesContract';
import { NewDot, StrainChips } from '../diarios/diaryParts';
import { diariesPath, diaryPath } from '../diarios/diaryPaths';
import { HomeIcon } from './homeIcons';

// On a phone, where the tiles stack, every state keeps the loaded tile's room, so a reading that
// arrives, is empty or fails never moves the tiles under it. From `md` the grid row decides.
const tileRoom = 'max-md:min-h-[17.5rem]';

/**
 * «Diário fixado» (docs/specs/home.md, «Tiles»; proposal A, owner, 2026-12-11): the member's one
 * pinned diary. From `md` two columns: on the left «Diário fixado» at the top and, at the foot, the
 * name with the dot when it has news, «por @apelido» and the strains; on the right a dark bubble as
 * tall as the tile with «Última mensagem», the text cut at three lines and «@apelido · dd/mm/aaaa
 * HH:MM». Below `md` the bubble goes under the diary. The whole tile is the link to the diary.
 * With no pin, «Nenhum diário fixado.» and «Ver diários».
 */
export function PinnedDiaryTile({ className }: { readonly className: string }) {
  const titleId = useId();
  const pinned = usePinnedDiary();

  if (pinned.data !== undefined && pinned.data !== null) {
    return <PinnedDiaryLink diary={pinned.data} className={`${tileRoom} ${className}`} />;
  }
  return (
    <Tile tone="gold" labelledBy={titleId} className={`${tileRoom} ${className}`}>
      <TileTitle id={titleId}>Diário fixado</TileTitle>
      {pinned.isError && !pinned.isFetching ? (
        <ErrorMessage
          onRetry={() => {
            void pinned.refetch();
          }}
        >
          Não foi possível carregar o diário fixado.
        </ErrorMessage>
      ) : pinned.data === null ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-2 py-4 text-center">
          <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-tile-dark/14">
            <HomeIcon name="leaf" />
          </span>
          <p className="font-semibold">Nenhum diário fixado.</p>
          <p className="max-w-80 text-sm">Fixe um diário em Diários para ver aqui as novidades dele.</p>
          <TextLink to={diariesPath} className="text-tile-dark">
            Ver diários
          </TextLink>
        </div>
      ) : (
        <>
          <p role="status" className="sr-only">
            Carregando o diário fixado…
          </p>
          <PinnedPlaceholder />
        </>
      )}
    </Tile>
  );
}

/** A still placeholder line on the gold tile, where `TilePlaceholder`'s light fill would not show. */
function GoldPlaceholder({ className }: { readonly className: string }) {
  return <span aria-hidden="true" className={`block rounded-[1.375rem] bg-tile-dark/12 ${className}`} />;
}

/** The two columns from `md` (proposal A, owner, 2026-12-11): the diary on the left, the last message on the right. */
const columns = 'grid min-h-0 flex-1 grid-rows-[auto_minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:grid-rows-1';

/** The last message's dark bubble, as tall as the tile from `md`. */
const bubble =
  'flex min-h-0 flex-col gap-1.5 overflow-hidden rounded-[1.375rem] bg-tile-dark/88 px-4 py-3.5 text-off-white max-md:min-h-36';

/** The loaded layout, still: the name, the nickname and a chip on the left, the message's bubble on the right. */
function PinnedPlaceholder() {
  return (
    <div className={columns}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <GoldPlaceholder className="mt-1 h-7 w-2/3 md:mt-auto" />
        <GoldPlaceholder className="h-5 w-1/3" />
        <GoldPlaceholder className="h-8 w-1/3" />
      </div>
      <span aria-hidden="true" className={bubble} />
    </div>
  );
}

function PinnedDiaryLink({ diary, className }: { readonly diary: Diary; readonly className: string }) {
  const headingId = useId();
  const nameId = useId();
  const newId = useId();
  const ownerId = useId();
  const messageId = useId();

  return (
    <section aria-labelledby={headingId} className={`flex ${className}`}>
      <Link
        to={diaryPath(diary.id)}
        aria-labelledby={`${headingId} ${nameId}${diary.hasNew ? ` ${newId}` : ''}`}
        aria-describedby={`${ownerId} ${messageId}`}
        className="flex min-h-full min-w-0 flex-1 flex-col rounded-[2rem] border border-transparent bg-tile-gold p-5 text-tile-dark hover:bg-[color-mix(in_srgb,var(--color-tile-gold)_90%,var(--color-off-white))] short:p-4"
      >
        <span className={columns}>
          <span className="flex min-w-0 flex-col gap-1.5">
            <h2 id={headingId} className="text-sm font-semibold">
              Diário fixado
            </h2>
            <span className="mt-1 flex items-center gap-2 md:mt-auto">
              <span id={nameId} className="min-w-0 text-xl leading-[1.3] font-bold wrap-break-word">
                {diary.title}
              </span>
              {diary.hasNew && <NewDot id={newId} onGold />}
            </span>
            <span id={ownerId} className="flex flex-col gap-1.5">
              <span className="text-sm wrap-break-word">por @{diary.owner.nickname}</span>
              <span className="mt-0.5 flex flex-wrap gap-1.5">
                <StrainChips strains={diary.strains} tone="on-gold" />
              </span>
            </span>
          </span>
          <LastMessage id={messageId} diaryId={diary.id} />
        </span>
      </Link>
    </section>
  );
}

/** The diary's newest message, from the newest page of its feed, in a dark bubble. */
function LastMessage({ id, diaryId }: { readonly id: string; readonly diaryId: string }) {
  const feed = useDiaryMessages(diaryId);
  const last = feedMessages(feed.data).at(-1);

  return (
    <span id={id} className={bubble}>
      <span className="text-xs font-semibold text-og-gold">Última mensagem</span>
      {feed.isPending ? (
        <span aria-hidden="true" className="block h-12 rounded-[1.375rem] bg-off-white/12" />
      ) : feed.isError ? (
        <span className="text-sm">Não foi possível carregar a última mensagem.</span>
      ) : last === undefined ? (
        <span className="text-sm">Ainda não há mensagens.</span>
      ) : (
        <>
          {last.text === '' ? (
            // A message that is only a photo: its text is empty (readings chosen 19).
            <span className="inline-flex items-center gap-1.5 leading-6">
              <DiaryIcon name="image" size={20} />
              Foto
            </span>
          ) : (
            <span className="line-clamp-3 leading-6 wrap-anywhere">{last.text}</span>
          )}
          <span className="mt-auto text-sm wrap-break-word text-green-gray">
            @{last.author.nickname} ·{' '}
            <time dateTime={last.createdAt}>{formatDiaryInstant(last.createdAt)}</time>
          </span>
        </>
      )}
    </span>
  );
}
