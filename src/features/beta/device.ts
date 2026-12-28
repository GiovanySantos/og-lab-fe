import { clip } from './journal';

/** What a report says about the device and the page, read when it is sent. Nothing here names the person. */
export interface DeviceFact {
  readonly label: string;
  readonly value: string;
}

/** A property the DOM's types do not know yet (Chromium only), read without trusting its shape. */
function extra(target: object, key: string): unknown {
  const value: unknown = Reflect.get(target, key);
  return value;
}

function field(target: unknown, key: string): unknown {
  return typeof target === 'object' && target !== null ? extra(target, key) : undefined;
}

function browserOf(nav: DeviceWindow['navigator']): string {
  const data = extra(nav, 'userAgentData');
  const brands = field(data, 'brands');
  const brand = Array.isArray(brands)
    ? brands
        .map((entry: unknown) => ({ name: field(entry, 'brand'), version: field(entry, 'version') }))
        .find(({ name }) => typeof name === 'string' && !/Not.?A.?Brand|Chromium/i.test(name))
    : undefined;
  if (brand !== undefined && typeof brand.name === 'string' && typeof brand.version === 'string') {
    const platform = field(data, 'platform');
    return `${brand.name} ${brand.version} · ${typeof platform === 'string' ? platform : '?'}${field(data, 'mobile') === true ? ' (celular)' : ''}`;
  }
  const ua = nav.userAgent;
  const match = /(Firefox|Edg|OPR|SamsungBrowser|CriOS|FxiOS|Chrome|Version)\/([\d.]+)/.exec(ua);
  const os = /Android [\d.]+|iPhone OS [\d_]+|iPad|Mac OS X [\d_]+|Windows NT [\d.]+|Linux/.exec(ua)?.[0] ?? '?';
  const name = match?.[1] === 'Version' ? 'Safari' : (match?.[1] ?? 'Navegador');
  return `${name} ${match?.[2] ?? ''} · ${os.replace(/_/g, '.')}`;
}

function connectionOf(nav: DeviceWindow['navigator']): string {
  const connection = extra(nav, 'connection');
  const type = field(connection, 'effectiveType');
  const rtt = field(connection, 'rtt');
  return [
    nav.onLine ? 'on-line' : 'off-line',
    typeof type === 'string' ? `${type}${typeof rtt === 'number' ? `, ${String(rtt)} ms` : ''}` : '',
    field(connection, 'saveData') === true ? 'economia de dados' : '',
  ]
    .filter((part) => part !== '')
    .join(' · ');
}

/** The window as the facts read it; `window` in the app, a stand-in in the tests. */
export interface DeviceWindow {
  readonly navigator: Pick<Navigator, 'userAgent' | 'onLine' | 'maxTouchPoints' | 'language' | 'hardwareConcurrency'>;
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly screen: Pick<Screen, 'width' | 'height'>;
  readonly devicePixelRatio: number;
  readonly document: { readonly documentElement: { readonly dataset: DOMStringMap } };
  readonly performance: { getEntriesByType(type: string): readonly unknown[]; now(): number };
  matchMedia(query: string): { readonly matches: boolean };
}

export function deviceFacts(win: DeviceWindow): readonly DeviceFact[] {
  const nav = win.navigator;
  const memory = extra(nav, 'deviceMemory');
  const media = (query: string) => win.matchMedia(query).matches;
  const navigation = win.performance.getEntriesByType('navigation')[0];
  const mounted = field(navigation, 'domContentLoadedEventEnd');
  const facts: DeviceFact[] = [
    { label: 'Navegador e sistema', value: browserOf(nav) },
    {
      label: 'Tela',
      value: `${String(win.innerWidth)} × ${String(win.innerHeight)} de ${String(win.screen.width)} × ${String(win.screen.height)}, densidade ${String(win.devicePixelRatio)}`,
    },
    { label: 'Toque', value: media('(pointer: coarse)') ? `sim (${String(nav.maxTouchPoints)} pontos)` : 'não' },
    { label: 'Idioma e fuso', value: `${nav.language} · ${Intl.DateTimeFormat().resolvedOptions().timeZone}` },
    { label: 'Conexão', value: connectionOf(nav) },
    { label: 'Aparelho', value: `${String(nav.hardwareConcurrency)} núcleos${typeof memory === 'number' ? ` · ${String(memory)} GB` : ''}` },
    {
      label: 'Preferências',
      value: [
        media('(prefers-reduced-motion: reduce)') ? 'menos movimento' : '',
        win.document.documentElement.dataset['font'] === 'dyslexic' ? 'OpenDyslexic' : 'Roboto',
        media('(display-mode: standalone)') ? 'instalado na tela inicial' : 'no navegador',
      ]
        .filter((part) => part !== '')
        .join(' · '),
    },
    {
      label: 'Carregamento',
      value: `${typeof mounted === 'number' ? `${String(Math.round(mounted))} ms até a página montar · ` : ''}aberta há ${String(Math.round(win.performance.now() / 1000))} s`,
    },
  ];
  return facts.map((fact) => ({ label: fact.label, value: clip(fact.value) }));
}

/**
 * The build the tester runs: the hash in the name of the app's entry script (`/assets/index-…js`),
 * or `dev` when served by Vite.
 */
export function appVersionOf(doc: Pick<Document, 'querySelectorAll'>): string {
  for (const script of doc.querySelectorAll('script[type="module"][src]')) {
    const match = /\/assets\/[\w-]*?-([\w]{6,32})\.js$/.exec(script.getAttribute('src') ?? '');
    if (match?.[1] !== undefined) {
      return match[1];
    }
  }
  return 'dev';
}
