export type LessonActionIconName = 'up' | 'down' | 'edit' | 'delete';

const paths: Readonly<Record<LessonActionIconName, string>> = {
  up: 'M12 19V5M6 11l6-6 6 6',
  down: 'M12 5v14M6 13l6 6 6-6',
  edit: 'M4 20h4L19 9l-4-4L4 16z',
  delete: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13',
};

/** The icons of a lesson's actions, always decorative: the button that holds one has the name. */
export function LessonActionIcon({ name }: { readonly name: LessonActionIconName }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={20}
      height={20}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      <path d={paths[name]} />
    </svg>
  );
}
