import type { ReactNode } from 'react';

import type { DiaryVisibility } from './api/diariesContract';
import { DiaryIcon } from './diaryIcons';

/** A static chip of the mosaic: 32 px, `plant-black` at 32 % (or `og-gold` for «Fixado»), never outlined. */
export function Chip({
  children,
  tone = 'plain',
  size = 'md',
}: {
  readonly children: ReactNode;
  readonly tone?: 'plain' | 'gold';
  /** `sm`: 24 px, beside a line of text («Fixado» in the list). */
  readonly size?: 'md' | 'sm';
}) {
  return (
    <span
      className={`inline-flex max-w-full flex-none items-center gap-1.5 border border-transparent text-sm whitespace-nowrap ${size === 'md' ? 'h-8 rounded-2xl px-3' : 'h-6 rounded-xl px-1.5 lg:px-2'} ${tone === 'gold' ? 'bg-og-gold text-tile-dark' : 'bg-plant-black/32'}`}
    >
      {children}
    </span>
  );
}

const visibilityLabels: Readonly<Record<DiaryVisibility, string>> = {
  public: 'Público por link',
  members: 'Só membros',
};

/** «Público por link» with a link, or «Só membros» with a lock. */
export function VisibilityChip({ visibility }: { readonly visibility: DiaryVisibility }) {
  return (
    <Chip>
      <DiaryIcon name={visibility === 'public' ? 'link' : 'lock'} size={16} />
      {visibilityLabels[visibility]}
    </Chip>
  );
}

/** The strains as chips, then the visibility. */
export function DiaryChips({
  strains,
  visibility,
}: {
  readonly strains: readonly string[];
  readonly visibility: DiaryVisibility;
}) {
  return (
    <>
      {strains.map((strain) => (
        <Chip key={strain}>
          <span className="truncate">{strain}</span>
        </Chip>
      ))}
      <VisibilityChip visibility={visibility} />
    </>
  );
}

const avatarTones = [
  'bg-tile-green text-off-white',
  'bg-tile-deep-green text-off-white',
  'bg-tile-gold text-tile-dark',
  'bg-action-green text-off-white',
] as const;

/** The same tone for a nickname every time, from its characters. */
function avatarTone(nickname: string): string {
  const sum = Array.from(nickname).reduce((total, character) => total + (character.codePointAt(0) ?? 0), 0);
  return avatarTones[sum % avatarTones.length] ?? avatarTones[0];
}

/** A message's 36 px round avatar: the nickname's first two characters, decorative. */
export function NicknameAvatar({ nickname }: { readonly nickname: string }) {
  return (
    <span
      aria-hidden="true"
      className={`flex size-9 flex-none items-center justify-center rounded-full border border-transparent text-[0.8125rem] font-semibold ${avatarTone(nickname)}`}
    >
      {Array.from(nickname).slice(0, 2).join('').toLocaleUpperCase('pt-BR')}
    </span>
  );
}

/** The gold dot of a diary with new messages, with its hidden text (design-system.md, «Mosaic»). */
export function NewDot() {
  return (
    <>
      <span aria-hidden="true" className="inline-block size-2.5 flex-none rounded-full bg-og-gold forced-colors:bg-[CanvasText]" />
      <span className="sr-only">, tem novidade</span>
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
  readonly hint?: string;
  readonly role?: 'status' | 'alert';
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
