import { useId } from 'react';
import { Link } from 'react-router';

import { ErrorMessage } from '../../components/QueryStates';
import { Tile, TileTitle } from '../../components/Tile';
import { TextLink } from '../../components/TextLink';
import { feedMessages, formatDiaryDay, useDiaryMessages, usePinnedDiary } from '../diarios/api/diariesApi';
import type { Diary } from '../diarios/api/diariesContract';
import { NewDot, StrainChips } from '../diarios/diaryParts';
import { diariesPath, diaryPath } from '../diarios/diaryPaths';
import { HomeIcon } from './homeIcons';

// On a phone, where the tiles stack, every state keeps the loaded tile's room, so a reading that
// arrives, is empty or fails never moves the tiles under it. From `md` the grid row decides.
const tileRoom = 'max-md:min-h-[17.5rem]';

/**
 * «Diário fixado» (docs/specs/home.md, «Tiles»): the member's one pinned diary, its name with the
 * dot when it has news, its `@apelido`, its strains and its last message, cut at two lines, with
 * «@apelido · dd/mm/aaaa». The whole tile is the link to the diary. With no pin, «Nenhum diário
 * fixado.» and «Ver diários».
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

/** The loaded layout, still: the name, the nickname, a chip and the message's lines. */
function PinnedPlaceholder() {
  return (
    <div className="flex flex-1 flex-col gap-2.5">
      <GoldPlaceholder className="h-7 w-2/3" />
      <GoldPlaceholder className="h-5 w-1/4" />
      <GoldPlaceholder className="h-8 w-1/3" />
      <GoldPlaceholder className="mt-auto h-12" />
    </div>
  );
}

function PinnedDiaryLink({ diary, className }: { readonly diary: Diary; readonly className: string }) {
  const headingId = useId();
  const nameId = useId();
  const newId = useId();
  const detailsId = useId();

  return (
    <section aria-labelledby={headingId} className={`flex ${className}`}>
      <Link
        to={diaryPath(diary.id)}
        aria-labelledby={`${headingId} ${nameId}${diary.hasNew ? ` ${newId}` : ''}`}
        aria-describedby={detailsId}
        className="flex min-h-full min-w-0 flex-1 flex-col gap-2.5 rounded-[2rem] border border-transparent bg-tile-gold p-5 text-tile-dark hover:bg-[color-mix(in_srgb,var(--color-tile-gold)_90%,var(--color-off-white))] short:gap-1.5 short:p-4"
      >
        <h2 id={headingId} className="text-card-title font-bold">
          Diário fixado
        </h2>
        <span className="flex items-center gap-2">
          <span id={nameId} className="min-w-0 text-lg font-semibold wrap-break-word">
            {diary.title}
          </span>
          {diary.hasNew && <NewDot id={newId} onGold />}
        </span>
        <span id={detailsId} className="flex min-h-0 flex-1 flex-col gap-2.5 short:gap-1.5">
          <span className="text-sm">@{diary.owner.nickname}</span>
          <span className="flex flex-wrap gap-1.5">
            <StrainChips strains={diary.strains} tone="on-gold" />
          </span>
          <LastMessage diaryId={diary.id} />
        </span>
      </Link>
    </section>
  );
}

/** The diary's newest message, from the newest page of its feed. */
function LastMessage({ diaryId }: { readonly diaryId: string }) {
  const feed = useDiaryMessages(diaryId);
  const last = feedMessages(feed.data).at(-1);

  if (feed.isPending) {
    return <GoldPlaceholder className="mt-auto h-12" />;
  }
  return (
    <span className="mt-auto flex flex-col">
      {feed.isError ? (
        <span className="text-sm">Não foi possível carregar a última mensagem.</span>
      ) : last === undefined ? (
        <span className="text-sm">Ainda não há mensagens.</span>
      ) : (
        <>
          <span className="line-clamp-2 wrap-anywhere">{last.text}</span>
          <span className="text-sm">
            @{last.author.nickname} · <time dateTime={last.createdAt}>{formatDiaryDay(last.createdAt)}</time>
          </span>
        </>
      )}
    </span>
  );
}
