import { type ReactNode, use, useId } from 'react';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { fieldFillClasses } from '../../components/fieldErrorClasses';

import { formatDiaryDay, formatDiaryTime } from './api/diaryDates';
import { authorTone } from './authorTones';
import { AvatarPhotoContext } from './avatarPhoto';
import { DiaryIcon } from './diaryIcons';
import { arrivedText } from './feedChanges';

/** A static chip of the mosaic: 32 px, `plant-black` at 32 % (or `og-gold` for «Fixado»), never outlined. */
export function Chip({
  children,
  tone = 'plain',
  size = 'md',
}: {
  readonly children: ReactNode;
  /** `on-gold`: a static chip on the gold tile («Diário fixado» of Início). */
  readonly tone?: 'plain' | 'gold' | 'on-gold';
  /** `sm`: 24 px, beside a line of text («Fixado» in the list). */
  readonly size?: 'md' | 'sm';
}) {
  return (
    <span
      className={`inline-flex max-w-full flex-none items-center gap-1.5 border border-transparent text-sm whitespace-nowrap ${size === 'md' ? 'h-8 rounded-2xl px-3' : 'h-6 rounded-xl px-1.5 lg:px-2'} ${tone === 'gold' ? 'bg-og-gold text-tile-dark' : tone === 'on-gold' ? 'bg-tile-dark/14' : 'bg-plant-black/32'}`}
    >
      {children}
    </span>
  );
}

/**
 * «Só membros» with a lock. A diary marked public reads the same while public diaries are closed
 * (decisions, 2026-12-22): nobody outside the members can read it.
 */
export function VisibilityChip() {
  return (
    <Chip>
      <DiaryIcon name="lock" size={16} />
      Só membros
    </Chip>
  );
}

/** The strains as chips, then the visibility. */
export function DiaryChips({ strains }: { readonly strains: readonly string[] }) {
  return (
    <>
      <StrainChips strains={strains} />
      <VisibilityChip />
    </>
  );
}

const avatarSizes = {
  md: 'size-9 text-[0.8125rem]',
  lg: 'size-12 text-sm',
  xl: 'size-19 text-xl',
} as const;

/**
 * A round avatar: the member's profile photo inside the signed-in shell (profile v1, reading 15),
 * or the nickname's first two characters, decorative, in its author's tone, while there is none,
 * while it loads or when it cannot be read. `md` (36 px) beside a message; `lg` (48 px) and `xl`
 * (76 px) for the people of a voice room.
 */
export function NicknameAvatar({ nickname, size = 'md' }: { readonly nickname: string; readonly size?: keyof typeof avatarSizes }) {
  const photo = use(AvatarPhotoContext);

  return (
    <span
      aria-hidden="true"
      className={`flex flex-none items-center justify-center overflow-hidden rounded-full border border-transparent font-semibold text-off-white ${avatarSizes[size]} ${authorTone(nickname)}`}
    >
      {photo({ nickname, initials: Array.from(nickname).slice(0, 2).join('').toLocaleUpperCase('pt-BR') })}
    </span>
  );
}

/**
 * The dot of a diary with new messages, with its hidden text (design-system.md, «Mosaic»): gold,
 * or `tile-dark` on the gold tile, where gold would not show.
 */
export function NewDot({ id, onGold = false }: { readonly id?: string; readonly onGold?: boolean }) {
  return (
    <>
      <span
        aria-hidden="true"
        className={`inline-block size-2.5 flex-none rounded-full forced-colors:bg-[CanvasText] ${onGold ? 'bg-tile-dark' : 'bg-og-gold'}`}
      />
      <span id={id} className="sr-only">
        , tem novidade
      </span>
    </>
  );
}

/** A centred state inside a tile's body: an icon in a 44 px round fill, a sentence, a hint and an action. */
export function BodyState({
  icon,
  title,
  hint,
  role,
  children,
}: {
  readonly icon: ReactNode;
  readonly title: string;
  readonly hint?: string | undefined;
  readonly role?: 'status' | 'alert' | undefined;
  readonly children?: ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2 px-2 py-6 text-center">
      <span aria-hidden="true" className="flex size-11 items-center justify-center rounded-full bg-plant-black/40">
        {icon}
      </span>
      <div role={role} className="flex flex-col items-center gap-1">
        <p className="font-semibold wrap-anywhere">{title}</p>
        {hint !== undefined && <p className="max-w-80 text-sm">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** «08/12/2026» between two rules: the day of the messages under it, always dd/mm/aaaa. */
export function DayDivider({ day }: { readonly day: string }) {
  return (
    <p className="mt-2 flex items-center gap-2.5 text-[0.8125rem] text-green-gray before:flex-1 before:border-t before:border-off-white/14 after:flex-1 after:border-t after:border-off-white/14">
      {day}
    </p>
  );
}

/** What a bubble shows of a message, members' or public. */
export interface BubbleMessage {
  readonly author: { readonly nickname: string };
  readonly text: string;
  readonly createdAt: string;
  readonly editedAt: string | null;
}

/**
 * A message's avatar and bubble: «@apelido», the time (HH:MM) and the text, as plain text with
 * its line breaks (never HTML, never a link), and «(editada)» after an edit. Each author has a
 * tone of their own, the reader included, the same as their avatar's (owner, 2026-12-11).
 */
export function MessageBubble({ message }: { readonly message: BubbleMessage }) {
  return (
    <>
      <NicknameAvatar nickname={message.author.nickname} />
      <div
        className={`min-w-0 max-w-[min(40rem,100%)] rounded-[1.375rem] border border-transparent px-4 py-2.5 ${authorTone(message.author.nickname)}`}
      >
        {/* The nickname never breaks inside itself: when the line has no room the time moves under
            it, and a nickname wider than the bubble ends in an ellipsis (its whole text is still
            read, and shown on hover). */}
        <p className="flex flex-wrap items-baseline gap-x-1.5">
          <span
            data-nickname=""
            title={`@${message.author.nickname}`}
            className="max-w-full min-w-0 truncate text-[0.9375rem] font-semibold"
          >
            @{message.author.nickname}
          </span>
          <time dateTime={message.createdAt} className="text-[0.8125rem] text-green-gray">
            {formatDiaryTime(message.createdAt)}
          </time>
        </p>
        <p className="whitespace-pre-wrap wrap-anywhere">
          {message.text}
          {message.editedAt !== null && <span className="text-[0.8125rem] text-green-gray"> (editada)</span>}
        </p>
      </div>
    </>
  );
}

/** The list's search field: a filled pill with the magnifier, named by a hidden label. */
export function DiarySearchField({
  label,
  placeholder,
  value,
  onChange,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
}) {
  const searchId = useId();

  return (
    <div className="relative min-w-0 flex-[1_1_13.75rem]">
      <label htmlFor={searchId} className="sr-only">
        {label}
      </label>
      <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-plant-black">
        <DiaryIcon name="search" />
      </span>
      <input
        id={searchId}
        type="search"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        enterKeyHint="search"
        onChange={(event) => {
          onChange(event.currentTarget.value);
        }}
        className={`h-11 w-full min-w-0 rounded-[1.375rem] pr-4 pl-11 ${fieldFillClasses}`}
      />
    </div>
  );
}

interface DiaryRowLinkProps {
  readonly to: string;
  /** The diary open beside the list, from `md`: `aria-current` and a lighter fill, never a coloured ring. */
  readonly selected: boolean;
  readonly title: string;
  readonly nickname: string;
  readonly lastActivityAt: string;
  /** Beside «@apelido · dd/mm/aaaa», such as «Fixado». */
  readonly badge?: ReactNode;
  /** After the name, such as the new-content dot. */
  readonly mark?: ReactNode;
  /** The chips under the name: the strains, and the visibility on the members' list. */
  readonly chips: ReactNode;
}

/** A row of a diaries list, the whole row a link: «@apelido · dd/mm/aaaa», the name and the chips. */
export function DiaryRowLink({ to, selected, title, nickname, lastActivityAt, badge, mark, chips }: DiaryRowLinkProps) {
  return (
    <Link
      to={to}
      aria-current={selected ? 'page' : undefined}
      className={`flex min-h-18 items-center gap-3 rounded-[1.375rem] border border-transparent py-3 pr-3 pl-4 -outline-offset-2 ${selected ? 'bg-off-white/14 forced-colors:border-[Highlight] forced-colors:border-2' : 'bg-plant-black/28 hover:bg-plant-black/44'}`}
    >
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-start justify-between gap-2">
          <span className="min-w-0 text-sm wrap-break-word">
            @{nickname} · <time dateTime={lastActivityAt}>{formatDiaryDay(lastActivityAt)}</time>
          </span>
          {badge}
        </span>
        <span className="flex items-center gap-2">
          <span className="min-w-0 text-[1.0625rem] font-semibold wrap-break-word">{title}</span>
          {mark}
        </span>
        <span className="mt-1.5 flex flex-wrap gap-1.5">{chips}</span>
      </span>
    </Link>
  );
}

/** The strains as chips. */
export function StrainChips({ strains, tone = 'plain' }: { readonly strains: readonly string[]; readonly tone?: 'plain' | 'on-gold' }) {
  return strains.map((strain) => (
    <Chip key={strain} tone={tone}>
      <span className="truncate">{strain}</span>
    </Chip>
  ));
}

interface DiaryHeaderProps {
  readonly titleId: string;
  readonly title: string;
  /** Below `md`, where the diary is a screen of its own: the link back to the list. */
  readonly back?: { readonly to: string; readonly label: string } | undefined;
  readonly actions?: ReactNode;
}

/** A diary tile's header: the back link (phone), the actions and the diary's name, the tile's h2. */
export function DiaryHeader({ titleId, title, back, actions }: DiaryHeaderProps) {
  const heading = (
    <h2 id={titleId} tabIndex={-1} className="min-w-0 flex-1 text-card-title font-bold wrap-anywhere max-md:text-lg">
      {title}
    </h2>
  );

  return back !== undefined ? (
    <div className="flex flex-col gap-1">
      <div className="flex items-center gap-2.5">
        <Link
          to={back.to}
          className="inline-flex min-h-11 flex-1 items-center gap-1 text-back font-semibold text-success-green underline-offset-4 hover:underline"
        >
          <DiaryIcon name="back" />
          {back.label}
        </Link>
        {actions}
      </div>
      {heading}
    </div>
  ) : (
    <div className="flex min-h-11 items-center gap-2.5">
      {heading}
      {actions}
    </div>
  );
}

/**
 * The feed's live parts: «Novas mensagens» at the bottom of the feed while a message has arrived
 * below where the reader is reading, and a polite announcement of the messages that arrived.
 */
export function FeedArrivals({
  unseen,
  arrived,
  onShow,
}: {
  readonly unseen: boolean;
  readonly arrived: number;
  readonly onShow: () => void;
}) {
  return (
    <>
      {unseen && (
        <div className="pointer-events-none sticky bottom-2 z-10 flex justify-center">
          <Button variant="primary" className="pointer-events-auto gap-2 shadow-lg" onClick={onShow}>
            Novas mensagens
            <DiaryIcon name="down" size={20} />
          </Button>
        </div>
      )}
      <p role="status" className="sr-only">
        {arrived > 0 ? arrivedText(arrived) : ''}
      </p>
    </>
  );
}
