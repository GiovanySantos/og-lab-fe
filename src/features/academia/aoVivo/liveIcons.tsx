/** The live classes' icons, from the canvas «Academia OG»: the bell, the bell on, the plus, the arrows and the close. */
export type LiveIconName = 'bell' | 'bell-on' | 'plus' | 'previous' | 'next' | 'close' | 'enter';

const paths: Readonly<Record<LiveIconName, readonly string[]>> = {
  bell: ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4'],
  'bell-on': ['M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z', 'M10 21h4', 'M9 11l2 2 4-4'],
  plus: ['M12 5v14', 'M5 12h14'],
  previous: ['M15 6l-6 6 6 6'],
  next: ['M9 6l6 6-6 6'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  enter: ['M12 12h.01', 'M8.5 15.5a5 5 0 0 1 0-7', 'M15.5 8.5a5 5 0 0 1 0 7', 'M5.6 18.4a9 9 0 0 1 0-12.8', 'M18.4 5.6a9 9 0 0 1 0 12.8'],
};

export function LiveIcon({ name, size = 20 }: { readonly name: LiveIconName; readonly size?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="flex-none"
    >
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
