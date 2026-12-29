import type { ReactNode } from 'react';

import {
  type ReaderFont,
  type ReaderLayout,
  readerLayouts,
  readerFonts,
  type ReaderSettings,
  readerSizes,
  type ReaderSpacing,
  readerSpacings,
  type ReaderTheme,
  readerThemes,
  type ReaderWidth,
  readerWidths,
} from './readerSettings';

const themeLabels: Readonly<Record<ReaderTheme, string>> = { escuro: 'Escuro', papel: 'Papel', sepia: 'Sépia' };
const fontLabels: Readonly<Record<ReaderFont, string>> = { roboto: 'Roboto', literata: 'Literata', dyslexic: 'OpenDyslexic' };
const spacingLabels: Readonly<Record<ReaderSpacing, string>> = { justo: 'Justo', normal: 'Normal', folgado: 'Folgado' };
const layoutLabels: Readonly<Record<ReaderLayout, string>> = { rolando: 'Rolando', paginas: 'Páginas' };
const widthLabels: Readonly<Record<ReaderWidth, string>> = { estreita: 'Estreita', media: 'Média', larga: 'Larga' };

interface ChoicesProps<T extends string> {
  readonly legend: string;
  /** Spans the whole panel. */
  readonly wide?: boolean;
  /** Shown, not offered: the choice has no effect now. */
  readonly disabled?: boolean;
  /** A line after the choices. */
  readonly note?: string | undefined;
  readonly values: readonly T[];
  readonly labels: Readonly<Record<T, string>>;
  readonly current: T;
  readonly onPick: (value: T) => void;
}

function Choices<T extends string>({ legend, wide = false, disabled = false, note, values, labels, current, onPick }: ChoicesProps<T>) {
  return (
    <Group legend={legend} wide={wide}>
      {values.map((value) => (
        <PanelButton
          key={value}
          pressed={value === current}
          disabled={disabled}
          onClick={() => {
            onPick(value);
          }}
        >
          {labels[value]}
        </PanelButton>
      ))}
      {note !== undefined && <span className="flex min-h-11 items-center text-sm opacity-90">{note}</span>}
    </Group>
  );
}

function Group({ legend, wide = false, children }: { readonly legend: string; readonly wide?: boolean; readonly children: ReactNode }) {
  return (
    <fieldset className={`flex min-w-0 flex-col gap-1.5 ${wide ? 'sm:col-span-2 lg:col-span-3' : ''}`}>
      <legend className="mb-1.5 text-xs font-semibold tracking-wide uppercase opacity-80">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </fieldset>
  );
}

function PanelButton({
  pressed,
  label,
  disabled = false,
  onClick,
  children,
}: {
  readonly pressed?: boolean;
  readonly label?: string;
  readonly disabled?: boolean;
  readonly onClick: () => void;
  readonly children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 cursor-pointer rounded-lg border px-3 text-sm font-semibold disabled:cursor-default disabled:opacity-45 ${pressed === true ? 'border-current bg-current/15' : 'border-current/25 hover:bg-current/10'}`}
    >
      {pressed === true && <span aria-hidden="true">✓ </span>}
      {children}
    </button>
  );
}

/**
 * «Ajustes de leitura» (the canvas approved on 2026-12-28): «Leitura», rolando or em páginas
 * (the canvas «Biblioteca: leitura em páginas», 2026-12-29), the page's theme, the font
 * (OpenDyslexic among them), the size and the spacing, applied at once and kept on the device,
 * and listening to the chapter with the device's voice where the browser can speak.
 */
interface ReaderSettingsPanelProps {
  readonly settings: ReaderSettings;
  readonly onChange: (settings: ReaderSettings) => void;
  /** Reading the chapter aloud, when the device can. */
  readonly voice?: { readonly speaking: boolean; readonly onToggle: (on: boolean) => void } | undefined;
}

export function ReaderSettingsPanel({ settings, onChange, voice }: ReaderSettingsPanelProps) {
  const size = readerSizes[settings.size] ?? 18;

  return (
    <section aria-label="Ajustes de leitura" className="mx-auto grid max-w-5xl gap-4 px-4 pb-4 font-body sm:grid-cols-2 lg:grid-cols-3">
      <Choices
        legend="Leitura"
        wide
        values={readerLayouts}
        labels={layoutLabels}
        current={settings.layout}
        note={settings.layout === 'paginas' ? 'Vire com ← → ou clicando nas margens. Duas páginas lado a lado em telas largas, uma no celular.' : 'O capítulo numa página só, que desce rolando.'}
        onPick={(layout) => { onChange({ ...settings, layout }); }}
      />
      <Choices legend="Tema da página" values={readerThemes} labels={themeLabels} current={settings.theme} onPick={(theme) => { onChange({ ...settings, theme }); }} />
      <Choices legend="Fonte" values={readerFonts} labels={fontLabels} current={settings.font} onPick={(font) => { onChange({ ...settings, font }); }} />
      <Group legend={`Tamanho do texto · ${String(size)} px`}>
        <PanelButton label="Diminuir o texto" disabled={settings.size === 0} onClick={() => { onChange({ ...settings, size: settings.size - 1 }); }}>
          A−
        </PanelButton>
        <PanelButton label="Aumentar o texto" disabled={settings.size === readerSizes.length - 1} onClick={() => { onChange({ ...settings, size: settings.size + 1 }); }}>
          A+
        </PanelButton>
      </Group>
      <Choices legend="Espaço entre linhas" values={readerSpacings} labels={spacingLabels} current={settings.spacing} onPick={(spacing) => { onChange({ ...settings, spacing }); }} />
      <Choices
        legend="Largura da coluna"
        values={readerWidths}
        labels={widthLabels}
        current={settings.width}
        disabled={settings.layout === 'paginas'}
        note={settings.layout === 'paginas' ? 'Em páginas, a largura é a da página.' : undefined}
        onPick={(width) => { onChange({ ...settings, width }); }}
      />
      {voice !== undefined && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={voice.speaking}
            onChange={(event) => {
              voice.onToggle(event.currentTarget.checked);
            }}
            className="size-5 accent-success-green"
          />
          Ouvir o capítulo com a voz do aparelho
        </label>
      )}
    </section>
  );
}
