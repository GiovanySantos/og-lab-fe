import { gearHub, gearOutline } from '../../components/gearIcon';

/** The Diários stroke icons, drawn on the approved prototype (decisions, 2026-12-11), always `aria-hidden`. */
export type DiaryIconName =
  | 'search'
  | 'plus'
  | 'pin'
  | 'gear'
  | 'flag'
  | 'trash'
  | 'pen'
  | 'send'
  | 'back'
  | 'down'
  | 'lock'
  | 'link'
  | 'leaf'
  | 'chat'
  | 'alert'
  | 'check'
  | 'star'
  | 'move'
  | 'ban'
  | 'image'
  | 'close'
  | 'more';

const paths: Readonly<Record<Exclude<DiaryIconName, 'gear'>, readonly string[]>> = {
  search: ['M20 20l-3.5-3.5', 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z'],
  plus: ['M12 5v14', 'M5 12h14'],
  pin: ['M9 4h6l-1 6 4 3H6l4-3z', 'M12 13v7'],
  flag: ['M5 21V4h11l-2 4 2 4H5'],
  trash: ['M4 7h16', 'M10 11v6', 'M14 11v6', 'M6 7l1 13h10l1-13', 'M9 7V4h6v3'],
  pen: ['M4 20h4L19 9l-4-4L4 16z'],
  send: ['M4 12 20 4l-6 16-3-7z'],
  back: ['m14 6-6 6 6 6'],
  down: ['M12 5v14', 'm6 13 6 6 6-6'],
  lock: ['M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z', 'M8 11V8a4 4 0 0 1 8 0v3'],
  link: ['M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1', 'M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1'],
  leaf: ['M12 21v-9', 'M12 12C12 7 8.5 4 3 4c0 5 3.5 8 9 8z', 'M12 14.5c0-4 3-7 8.5-7 0 4.2-3 7-8.5 7z'],
  chat: ['M4 5h16v11H9l-5 4z'],
  alert: ['M12 3l10 18H2z', 'M12 10v5', 'M12 18v.5'],
  check: ['m5 12 5 5 9-10'],
  star: ['M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z'],
  move: ['M4 12h15', 'm13 6 6 6-6 6'],
  ban: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M5.7 5.7l12.6 12.6'],
  image: ['M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'm4 16 5-5 4 4 2.5-2.5L20 17', 'M15 9h.01'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  more: ['M5 12h.5', 'M11.75 12h.5', 'M18.5 12h.5'],
};

export function DiaryIcon({ name, size = 22 }: { readonly name: DiaryIconName; readonly size?: number }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      {name === 'gear' ? (
        <>
          <path d={gearOutline} />
          <circle {...gearHub} />
        </>
      ) : (
        paths[name].map((d) => <path key={d} d={d} />)
      )}
    </svg>
  );
}
