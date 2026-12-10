/** The Início's stroke icons, inline SVG drawn on the canvas, always `aria-hidden`. */
export type HomeIconName = 'megaphone' | 'leaf' | 'feeds' | 'alert' | 'plus';

const paths: Readonly<Record<HomeIconName, readonly string[]>> = {
  megaphone: ['M3 10v4h3l7 4.5v-13L6 10z', 'M16.5 9a4 4 0 0 1 0 6', 'M19 6.5a7.5 7.5 0 0 1 0 11'],
  leaf: ['M12 21v-9', 'M12 12C12 7 8.5 4 3 4c0 5 3.5 8 9 8z', 'M12 14.5c0-4 3-7 8.5-7 0 4.2-3 7-8.5 7z'],
  feeds: ['M5 6h14', 'M5 12h14', 'M5 18h9'],
  alert: ['M12 3l10 18H2z', 'M12 10v5', 'M12 18v.5'],
  plus: ['M12 5v14', 'M5 12h14'],
};

export function HomeIcon({ name, size = 22 }: { readonly name: HomeIconName; readonly size?: number }) {
  return (
    <svg
      aria-hidden="true"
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
      {paths[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
