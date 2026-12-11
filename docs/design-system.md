# Design system

The tokens, components and patterns of the OGLAB frontend. Sources: requirements v0.9 §7 and §8 (`requisitos-academia-og-v0.9.md`) and the mockups at the repository root (`01-academia-og.png`, `02-detalhe-curso.png`, `04-aula-ao-vivo.png`). Mockup values are measurements on a 1536 × 1024 reference grid, not a responsive specification.

Reuse before creating: solve a need with the props of a component below, then extend it; a pattern used by two features moves into `src/components` and into this document in the same change.

## Colour tokens

Defined in `src/styles/index.css`. The Tailwind default palette is removed, so a utility class can only use these 11 colours (`bg-plant-black`, `text-off-white`, `border-action-green`…), the mosaic's (see "Mosaic") and `alert-surface`. The one exception is system colours in forced-colours mode (see the last section).

| Token | Value | §8 name | Use |
|---|---|---|---|
| `plant-black` | `#101510` | Preto vegetal | Page background and panel fill, hover fill of the `bar` button |
| `oglab-green` | `#173D2B` | Verde OGLAB | The menu's glass fill (50 % on the collapsed pill, 90 % on the expanded pill and the phone's bar, solid where there is no blur or less transparency is asked for), the live class band above Client View |
| `forest-green` | `#223E30` | Verde floresta | The filled surface of panels, dialogs, the account menu and the dark tile (owner, 2026-12-11), status badge fill, progress track, the rules between table rows |
| `action-green` | `#39865B` | Verde ação | Progress track outline, the rule under table headers, the temporary password's box. No longer a card, panel, field or button border (owner, 2026-12-11) |
| `botanical-green` | `#6B9B73` | Verde botânico | Hover fill of the primary button |
| `og-gold` | `#E4C57B` | Dourado OG | Logo placeholder, focus ring, `emphasis` badge ("Ao vivo"), the side menu's current item (name, icon, 45 % inset ring, 16 % tint mixed into `oglab-green`) |
| `off-white` | `#F5F4EF` | Off-white | Main text, the fill of every field (owner, 2026-12-11), the secondary button's 12 % tonal fill, outline of the `bar` button, the side menu's items, its 18 % edge and rule and its 10 % hover tint |
| `green-gray` | `#B8C2B7` | Cinza esverdeado | Secondary text, subtitles outside panels, unavailable items, section and list status text, field and checkbox hints, a row's notes («Troca de senha pendente», «Sem nome», «(você)») and the text that stands in for its actions («Sua conta», «Cargo do sistema»), the help text under the login and password forms |
| `alert-red` | `#E07171` | Vermelho de alerta | A field's error message and its alert mark (on a `plant-black` pill), the `danger` button's hover and press fill, a failed copy of the temporary password, the `danger` button's outline and label and its hover and press fill. The `danger` use (P1) takes the red outside its sense in requirements §8, which keeps it for alerts and errors, by the owner's decision of 2026-12-01 |
| `success-green` | `#69B578` | Verde de sucesso | Primary button fill, progress fill, current item of an area's own navigation («Gestão») and its indicator, `standard` badge, text links (`TextLink`, the back link), a checked checkbox |
| `info-blue` | `#77AEDD` | Azul de informação | Not used yet |
| `alert-surface` | `#4B2A2A` | (2026-12-11) | The filled surface of an alert: error panels, a dialog's refusal, a tile's request alert, the `danger` button at rest |

**Filled, never outlined** (owner, 2026-12-11). Every card, panel, dialog and inner element is a filled token surface with no border of another colour; the variations are fills (green, deep green, gold, `forest-green`, `alert-surface`). A transparent 1 px border stays on each, so forced colours, which drop fills, still draw its edge.

Measured contrast (WCAG 2.x ratios):

| Pair | Ratio |
|---|---|
| `off-white` on `plant-black` | 16.77 |
| A field (`off-white`) against the page, `forest-green`, `tile-deep-green`, `tile-green` (WCAG 1.4.11, at least 3:1) | 16.77, 10.6, 6.87, 5.94 |
| `plant-black` text on a field | 16.77 |
| `og-gold` focus ring against `forest-green`, `tile-green` | 6.99, 3.91 |
| `off-white` on `alert-surface` | 11.46 |
| `off-white` on the secondary button's tonal fill (12 % `off-white`) over the page, `forest-green`, `tile-green` | 12.22, 7.49, 4.64 |
| `green-gray` on `plant-black` | 10.06 |
| `alert-red` on `plant-black` (also the `danger` button at rest: label, and outline against the page) | 5.96 |
| `plant-black` on `alert-red` (`danger` hover and press: label on the fill; the fill against the page is the pair above) | 5.96 |
| `alert-red` on `forest-green`, on `oglab-green` | 3.76, 3.89: under 4.5, so no `danger` label sits on either fill |
| `og-gold` against `alert-red` (focus ring beside a hovered `danger` button) | 1.86, never adjacent: the ring's 2 px offset leaves a `plant-black` gap, and the ring meets 11.06 against it |
| `plant-black` on `success-green` (primary button) | 7.46 |
| `plant-black` on `botanical-green` (primary hover) | 5.77 |
| `off-white`, `green-gray` on the collapsed side menu (50 % `oglab-green` over the page's `plant-black` margin, the only thing it ever lies over) | 13.98, 8.39 |
| `off-white`, `green-gray` on the expanded side menu and the phone's bar (90 % `oglab-green`), worst case: over an `off-white` area | 8.25, 4.95 (over `success-green`, the primary button: 9.26, 5.55) |
| `og-gold` on the side menu's current item (16 % `og-gold` mixed into `oglab-green`, opaque, so whatever lies under the menu) | 5.12 |
| `off-white` on the side menu's 10 % `off-white` hover tint: collapsed pill; expanded pill or phone's bar, worst case over an `off-white` area | 10.48; 6.34 |
| Badge text on `forest-green`: `green-gray`, `success-green`, `og-gold` | 6.36, 4.71, 6.99 |
| `action-green` on `plant-black` (panel, track and field outline) | 4.17 |
| `forest-green` on `plant-black` (track fill alone) | 1.58, so the track needs its outline |
| `off-white` on `oglab-green` (the live class band's status; label and outline of the `bar` button, the band's «Sair da sala»; the side menu's items where it has no blur) | 10.97 |
| `plant-black` on `oglab-green` (hover fill of the `bar` button) | 1.53, not required to identify the control: the label («Sair», «Sair da sala») does, and the outline stays (Understanding 1.4.11, Hover states) |

## Type

- Family: Roboto (`@fontsource-variable/roboto`, self-hosted) for text and headings alike, through the `font-body` and `font-heading` tokens (owner, 2026-12-11); `font-brand`, the logo's, stays Roboto whatever the reading font.
- **Reading font.** The account menu (the avatar) offers «Padrão (Roboto)» or «OpenDyslexic» (`@fontsource/opendyslexic`, OFL-1.1, self-hosted). OpenDyslexic's faces load only when it is chosen (a dynamic import of `src/styles/openDyslexic.css` in `src/lib/readingFont.ts`), and `html[data-font='dyslexic']` swaps `font-body` and `font-heading` to `'OpenDyslexic OG', 'Roboto Variable'`. The choice is kept on the device, in `localStorage` behind `try`/`catch`; any failure, or OpenDyslexic failing to load, falls back to Roboto. It is applied before the first render. Switching fonts keeps text close to Roboto's room, with the same line heights (owner, 2026-12-11; see "OpenDyslexic calibration"); layouts still never count on a font's width, and what does not fit scrolls inside its card. No font comes from Google Fonts or any CDN.
- **OpenDyslexic calibration** (`src/styles/openDyslexic.css`, owner, 2026-12-11). At the same size OpenDyslexic draws text much wider than Roboto, so its own `@font-face` rules (not Fontsource's CSS) scale it down: to 80 %, the owner's choice of 2026-12-11 after comparing 70, 80, 87 and 94 % with the real fonts. Measured from the font files' tables (`unitsPerEm`, `OS/2`, `hhea`, `hmtx` advance widths, with fontTools) on nine pt-BR strings of the app, from «Salvar» to a two-sentence greeting:

  | | Roboto (400) | OpenDyslexic 400 | OpenDyslexic 700 |
  |---|---|---|---|
  | x-height, cap height (em) | 0.528, 0.711 | 0.56, 0.85 | 0.56, 0.85 |
  | ascent, descent (`hhea`, em) | 0.928, 0.244 | 1.30, 0.52 | 1.30, 0.52 |
  | space (em) | 0.248 | 0.847 | 0.869 |
  | letters' width vs Roboto, same size | 1 | ×1.49 to ×1.77, ×1.54 typical | ×1.55 to ×1.85, ×1.62 typical |
  | `size-adjust` | | 80 % | 76.6 % |
  | `ascent-override`, `descent-override`, `line-gap-override` | | 116 %, 30.5 %, 0 % | 121.1 %, 31.9 %, 0 % |
  | width of all nine strings vs Roboto, after | 1 | +22 % | +23 % |
  | x-height, cap height vs Roboto, after | 1 | 85 %, 96 % | 81 %, 92 % |

  - `size-adjust`: 80 % for the regular (owner, 2026-12-11). The bold keeps the same ratio, 80 × 67 / 70 = 76.6 %, which by measure gives it the same width gain as the regular (+23 % against +22 %). A typical line is 16 to 29 % wider than in Roboto (a short word like «Salvar» +42 %, a few pixels), the letters nearly as tall. 70 % kept lines within ~10 % but left the x-height at 74 %; 94 % would match the x-height and make lines about 1.5× wider.
  - «No page scroll» holds by structure, whatever the font: tiles are `min-h-0` with `scroll-inside`, so wider text can only make a tile scroll inside. Line heights do not change, so only the extra wrapped lines add height. Worked out by line breaking the app's longest texts at each tile's width (not measured in a browser): at 1366 × 768 the nickname warning in «Nome e apelido» goes from 2 lines to 3 (+19 px); at 1024 × 768 it goes from 3 to 4 and the reserved request alert from 1 to 2 (about +40 px in «Nome e apelido»), the greeting and the feeds' empty-state hint on Início from 2 lines to 3. «Senha» keeps its line count at both widths (its checklist is already one column at 1024; the long new-password error stays at 3 lines). «Nome e apelido» at 1024 × 768 is the likeliest tile to scroll inside, and the notice board scrolls inside by design.
  - The overrides, which `size-adjust` scales too, give the face Roboto's ascent and descent, so a line sits in its box as Roboto's does. Line heights are the type scale's own and do not change.
  - The space and «@» come from Roboto: the faces' `unicode-range` leaves out U+0020, U+00A0 and U+0040, so the next family in the stack draws them. OpenDyslexic draws «@» small, and at 80 % it sat below the letters of every `@apelido` (owner, 2026-12-11, option A of the Diários part 2 prototype). No `letter-spacing` or `word-spacing` is added for OpenDyslexic, and no `tracking-*` class applies to text in it (the only one, on `BrandMark`, sets Roboto, the logo's font).
  - Weights 500 and 600 use the 400 and 700 faces; there is no italic face.
  - To recalibrate, measure again from the files: keep the owner's 80 % for the regular, the bold in the same ratio, and Roboto's ascent and descent (override = Roboto's metric ÷ `size-adjust`).
- Scale:

| Token | Size | Use |
|---|---|---|
| `text-display` | 42 px | Page title, h1 |
| `text-section` | 26 px | Section title outside a panel, h2 («Cursos gravados», «Aulas ao vivo») |
| `text-card-title` | 20 px | Panel and card title, whatever its heading level: an h3 card title or an h2 panel title («Sala da aula», «Chat da aula»). Kept below the mockup on purpose, for a clear step from the section h2 |
| `text-back` | 18 px | Back link of inner screens |
| `text-lg` | 18 px | Page subtitle under the h1 (Tailwind's own size, 28 px line, so `min-h-7` is one line) |
| `text-button` | 17 px | Button label |
| `text-base` | 16 px | Body text, navigation, the side menu's names (medium; semibold for the current item) |
| `text-sm` | 14 px | Badge, note under an unavailable action, the note under «Entrar na aula» («A aula abre nesta página, com microfone e câmera desligados.»), the live class band's status, a text field's or a checkbox's hint, «Troca de senha pendente» under a status badge |
| `text-xs` | 12 px | "Em breve" under a side menu area, the e-mail under «Sair» (expanded pill) |
| `text-[0.6875rem]` | 11 px, medium | A tab's name on the phone's bottom bar, under its icon (the owner's canvas; the only use) |

The type rule: a title inside a `Panel` uses `text-card-title`, whatever its heading level; the heading level follows the page outline, the size follows the surface. `text-section` is only for a section title that stands on the page, outside any panel.

## Container

- `ShellContainer` centres the logo and every page. Its inner box is `max-w-shell` (1460 px), exactly the bar width of the mockups; the window margin (16 px, 24 px from `sm`) sits outside it.
- `shell-inset` is the horizontal inset shared by the logo and the page content (20 px, 36 px from `sm`), so the logo, titles and panels line up.
- The shell (`AppShell`) keeps the menu off the logo and the content: below `md` (768 CSS px), a bottom padding of 96 px plus the safe area (`env(safe-area-inset-bottom)`), so the phone's bar never covers the last content. From `md` it is a grid exactly the window's height (`100dvh`): a 52 px column for the menu and the content's column; a row for the logo and the avatar, then the content's row. The banner is a subgrid over both rows, which puts the side menu in the content's row (see "SideMenu"), and `main` fills the content's row (see "Layout stability", «No page scroll»).
- Nothing in the content has a fixed width; the menu's sizes are its own (see "SideMenu"). Card grids step from one column to two (`sm`) to the count given to `CardList` (`lg`). Content must reflow at 320 CSS px wide.

## Page header and the back-link space

`PageHeader` renders the h1, a `PageTitle` (see "Focus"), and the subtitle (`green-gray`). Above the h1 it keeps a slot at least 28 px tall (`min-h-7`, one line of `text-back`) for the back link of inner screens, so the title never moves between screens (§8). The entrance leaves it empty. Inner screens put "← Voltar à …" there, in `text-back`, at the same place on every screen (mockups 02 and 04). The slot is a minimum, not a height: where the link wraps (320 px with text spacing, WCAG 1.4.12) it pushes the title down instead of running over it.

The h1 breaks a word longer than its line (`wrap-break-word`), such as «especialistas» at 320 px with text spacing, so a title never scrolls the page sideways; words that fit are never broken.

The back link is `PageHeader`'s `back` prop (`{ to, label }`): a router link in `text-back` semibold `success-green` (text links' colour), with the arrow «←» drawn before the label and hidden from screen readers (`aria-hidden`), so its name is the label alone («Voltar à Academia OG»). It is a plain link, never a button, and leaving a page through it works like any navigation: the next page's h1 takes focus.

The subtitle is `text-lg` and at least one line tall (`min-h-7`), so a subtitle that waits for data keeps its line from the first render as an empty slot, as the back link's slot does: the live class page, whose h1 reads «Aula ao vivo» while the class loads or is unknown, leaves the subtitle empty until the class arrives and then fills it («Aula ao vivo · 12 nov · 19h00»), so nothing below it moves and the title is never repeated.

## Components

### BrandMark (`src/components/BrandMark.tsx`)

The OG LAB logo, alone in the banner above every signed-in page and at the top of the login panel. Until its SVG arrives it is a text placeholder: «OG LAB» in `og-gold`, Roboto (`font-brand`, which no reading font changes; it was Space Grotesk until 2026-12-11), 24 px bold, in a box at least 56 px tall (`min-h-14`). It is never cropped from a mockup PNG, and no separate "OG Lab" title goes next to it (§3 item 12).

### Brand files (`src/assets/brand/`)

The OG Lab logo the owner sent (2026-12-11): the ring with «AUTHENTIC», «OG LAB» and «BY FPUNK», the flask and the leaves. The files are kept in the repository to be imported by the code, so the build fingerprints them; the app does not use them yet: where the logo goes on screen is deferred (owner, 2026-12-11), and the text `BrandMark` stays. Every master is cropped to the ring with a 1 % margin, 1024 × 1024 px:

| File | What | Use it |
|---|---|---|
| `og-lab-logo-color.webp` | colour, transparent | the logo, on the app's dark surfaces (`plant-black`, the greens); the master the sizes below come from |
| `og-lab-logo-white.webp` | white, one colour, transparent | one-colour use on dark surfaces |
| `og-lab-logo-black.webp` | black, one colour, transparent | one-colour use on light surfaces (print, documents) |
| `og-lab-logo-color-on-black.jpg` | colour on a black square, no transparency | only where the background is black (a social avatar, a black slide) |
| `og-lab-logo-color-{46,92,138}.webp` | colour, 1x/2x/3x | the side menu (46 px, the rail's 66 px less its padding) |
| `og-lab-logo-color-{40,80,120}.webp` | colour, 1x/2x/3x | the phone's banner (40 px) |
| `og-lab-logo-color-{144,288,432}.webp` | colour, 1x/2x/3x | the auth panel (144 px) |

- **No metadata.** Every file holds only the image (privacy, AGENTS.md): no EXIF, XMP, C2PA, ICC profile or comment. The WebP files hold only their `VP8X`, `ALPH` and `VP8 ` chunks; the JPEG only its JFIF header, tables and image data. They were made from the owner's files by converting their colours to sRGB, rebuilding each image from its pixels alone and encoding it again (Pillow, a local tool, not a project dependency). A new brand file is made and checked the same way, by listing its chunks or markers.
- When the logo is drawn, it gets its `width` and `height` (no layout shift) and a `srcset` of its 1x, 2x and 3x files.

### Panel (`src/components/Panel.tsx`)

A filled surface (owner, 2026-12-11): `forest-green`, `off-white` text, no coloured border (a transparent one for forced colours), `rounded-xl`, 24 px padding.

- `tone`: `action` (default, `forest-green`) or `alert` (`alert-surface`, error states).
- `title` with `headingLevel` 2, 3 (default) or 4, always in `text-card-title` (see "Type"); `eyebrow` adds a short label above the title, read as part of it ("Aula 1: Introdução").
- `as="article"` for a self-contained item such as a card, `as="section"` for a part of a page («Sala da aula»): either is named by its title. Without a title the panel is a plain container.
- `headingRef` makes the title a target of programmatic focus (`tabIndex={-1}`, never a Tab stop), for a panel whose controls can go away (see "Focus"). `headingId` sets the title's id, for a control the title describes.
- `className` adds layout (`flex`, a grid span, a smaller vertical padding such as `py-3`); it never changes the colours.
- `panelClasses(tone)` (`src/components/panelClasses.ts`) is the same surface without the padding, for a box that must read as a panel but holds no panel content, such as the live class room's frame host.

### Button (`src/components/Button.tsx`)

46 px tall, 17 px semibold label, `rounded-lg`, filled, with no outline except `unavailable`'s (owner, 2026-12-11); `type="button"` unless asked otherwise. `ref` reaches the button.

- `primary`: `success-green` fill with `plant-black` text; hover fill `botanical-green`.
- `secondary`: tonal, a 12 % `off-white` fill with `off-white` text (20 % on hover, 25 % pressed), the same on the page, on cards and in dialogs; no outline.
- `bar`: for a button on the `oglab-green` live class band («Sair da sala»), where the secondary fill (1.53:1) and hover (1.04:1) barely differ from the bar. Transparent fill, `off-white` outline and text (10.97:1); hover fill `plant-black`, keeping the outline. Not `green-gray`, `og-gold` or `success-green`, which already mean unavailable, focus and the current page.
- `danger`: for an action that ends sessions or deletes, at its entry point and on the confirm button of its dialog: «Desativar» and «Redefinir senha» of a person, «Excluir» of a role (owner, 2026-12-01). Not for an action that undoes or only edits («Reativar», «Editar nome», «Editar cargos», «Renomear»), nor for a link. tonal like the secondary: the filled `alert-surface` under an `off-white` label (11.46:1), no outline (owner, 2026-12-11); hover and press (`active`) turn to an `alert-red` fill under a `plant-black` label (5.96:1). Only `danger` has a press style (`active:`), on purpose: a touch screen shows no hover, so the fill under the finger is the feedback that the destructive action was touched before its dialog opens; the other variants keep hover alone. Focus is the kit's ring (11.06:1 on `plant-black`). The red never carries the meaning alone: the label says what happens and the dialog says the consequence; in forced colours the outline and label take system colours, the red and the hover fill go, and the label stays the signal.
- `unavailable`: disabled, whatever the variant: no fill, dashed `green-gray` outline and text, no hover or pointer cue.

The look lives in `buttonClasses(variant, unavailable)` (`src/components/buttonClasses.ts`), shared with `ButtonLink`. The cursor rule: whatever acts shows the pointer, a button or a link styled as one alike (`cursor-pointer` in every variant); an unavailable button keeps the default cursor.

### ButtonLink (`src/components/ButtonLink.tsx`)

A router `Link` with the look of a `Button` of its `variant` (`primary` by default), for an action that leads to another screen, such as a live class card's «Ver aula ao vivo». It takes every `Link` prop (`to`, `aria-describedby`…) and a `className` for placement. It is never `unavailable`: a destination that does not exist yet is an `UnavailableAction`, a disabled button, never a link. Nor is it `danger`: its `variant` type (`ButtonLinkVariant`) leaves it out, since leading to a screen ends nothing.

### TextLink (`src/components/TextLink.tsx`)

A router `Link` that reads as a link: semibold `success-green`, underlined (`underline-offset-4`), for a way on that stands on its own line or beside buttons: «Ir para a Academia OG» on the not-found page, «Limpar busca» beside «Buscar», «Ir para Acesso às aulas ao vivo» in a dialog's footer. Its box is `inline-flex min-h-11 items-center`, at least 44 px tall, so it is as easy to hit as the buttons beside it; it shows the kit's focus ring. It takes every `Link` prop and a `className` for placement. A link that leads like a button does is a `ButtonLink`; the back link of inner screens is `PageHeader`'s own.

### ErrorMessage (`src/components/QueryStates.tsx`)

An `alert` `Panel` holding the message in `role="alert"` and, when `onRetry` is given, a secondary button described by the message.

- The button reads «Tentar novamente» unless `retryLabel` names another action.
- Without `onRetry` the message stands alone, for a failure that trying again here cannot fix («Você não tem acesso a esta aula…») or whose action lives elsewhere (an expired access, whose «Entrar de novo» is the panel's own button; a «Sair» not confirmed on a panel, whose own button is the way to try again).
- `className` places it, such as `self-stretch` inside a column that does not stretch its items, so the alert spans its panel.
- Inserted with its text, and inserted anew (a new `key`) on each failure, so a repeated failure is read again.

### TextField (`src/components/TextField.tsx`)

A labelled single-line input: the visible label above, 16 px semibold (`font-semibold`), tied by `htmlFor`; the input 46 px tall like the buttons, `rounded-lg`, full width, so it reflows at 320 px. **Filled, no border** (owner, 2026-12-11; `fieldFillClasses`, `src/components/fieldErrorClasses.ts`, shared with `TextAreaField` and `NicknameField`): an `off-white` fill with `plant-black` 16 px text, at least 3:1 against every surface it sits on (5.94:1 on `tile-green`, the lowest; WCAG 1.4.11), a transparent border for forced colours, and focus shown by the kit's `og-gold` ring on `:focus-visible`.

- `hint`: a short rule below the input in `green-gray` `text-sm` («Pelo menos 8 caracteres, com letra maiúscula…», «O novo nome aparece para a pessoa em até 1 hora.»), which describes the input; with an error, the input is described by the hint, then the error.
- `error`: the message goes below the input (and its hint), `alert-red` `text-sm` on its own `plant-black` pill (5.96:1; `fieldErrorClasses()`), opened by an alert triangle (`error-mark`, `src/styles/index.css`), and the input gets `aria-invalid="true"` and is described by the message. The state reads by the text and the mark, never by colour: the field has no border to turn red. The pill is used everywhere, since every surface is filled and `alert-red` falls under 4.5:1 on the fills.
- `errorShownIn`: the id of the element, elsewhere in the form, that shows the field's error; the field then draws none of its own. For a field whose errors are long and whose rule is drawn under it: the new password, whose checklist is its rule, shows its error in the tile's one message line.
- `labelAside`: a control on the label's row, such as «Esqueci minha senha» beside «Senha atual» on «Perfil»: before the input in reading and Tab order, as it is drawn.
- `errorMessages`: every error the field can show. With it the error's room is kept from the first render, as tall as the longest of them (a `ReservedMessage`, see "Layout stability"), so an error appearing never moves what lies under the field. `NicknameField` and `TextAreaField` take it too. Every mosaic form and every dialog form of Início and Perfil passes it.
- `ref` reaches the input, so a form can move focus to the first invalid field.
- Other input attributes pass through (`type`, `name`, `autoComplete`…). No placeholder stands in for the label, and no `maxLength` cuts what a person pastes: a length rule is a message.
- An autofilled field keeps the token colours (see "Forced colours").

### CheckboxField (`src/components/CheckboxField.tsx`)

A native checkbox: a 20 px box (`size-5`) drawn by the browser with `accent-color` `success-green` when checked, its visible label after it. The `label` element wraps the box and its text in one row at least 44 px tall (`flex min-h-11 items-center gap-3 cursor-pointer`), so a click anywhere on the row, the gap included, toggles the box, and the row is the large target. `hint` adds a `green-gray` `text-sm` note under the label, indented to it, which describes the box. Native, so Space, form data and forced colours work as the browser does them. Used by «Manter conectado» on the login page and by every role set of «Gestão» (`RoleCheckboxes`, a `fieldset` whose `legend` names the group). Other input attributes pass through (`name`, `checked`, `onChange`…).

### DataTable (`src/components/DataTable.tsx`)

A real table for a list a person compares across rows («Contas», «Cargos cadastrados»): a screen-reader-only `caption` that names it, `th scope="col"` headers on an `action-green` rule, and rows on `forest-green` rules (decorative: the cells carry the meaning). The table sits inside a focusable `region` named by the caption, which scrolls sideways when the window is narrower than `minWidth` (`min-w-xl` or `min-w-3xl`): a data table may scroll at 320 px (WCAG 1.4.10). The page writes the rows: the row's name in a `th scope="row"`, the other cells with `dataCell`, the last one (usually its actions) with `lastDataCell`, whose 4 px on the right (`pr-1`) hold the focus ring (2 px offset, 2 px outline) of a control that fills the cell, such as a `MenuButton`'s items, which the scroll region would otherwise clip.

### MenuButton (`src/components/MenuButton.tsx`)

The WAI-ARIA APG menu button, for several actions on one item of a list, where a row of buttons would cost a Tab stop each: «Gerenciar» on each person of «Pessoas». A secondary button (`aria-haspopup="menu"`, `aria-expanded`, `aria-controls` while open) opens a `menu` whose `menuitem`s are kit buttons of their variant, `secondary` or `danger`, stacked 8 px apart (`gap-2`), 46 px tall; the button and its items as wide as the menu (`w-full` of the root's width, as `UnavailableAction` does), so the column reads as one control.

- **Name.** The visible label first, then the text the `targetIds` point to (`aria-labelledby`): «Gerenciar Ana Souza ana.souza@example.com», so a list of the page's buttons stays distinct and the visible label starts the name (WCAG 2.5.3). The menu has the same name. `describedBy` adds a note, such as «Sua conta».
- **Sign.** A «▾» 8 px after the label (`ml-2`) shows that the button opens a menu, as `aria-haspopup` tells assistive technology; it reads «▴» while the menu is open, swapped with no animation. It is `aria-hidden` and outside the label's element, so the name stays «Gerenciar …»; being text, it takes the system colour in forced colours.
- **Keyboard.** Enter, Space and ↓ open it on the first item, ↑ on the last; ↓ and ↑ move and wrap, Home and End reach the ends; Enter or Space chooses; Escape closes it with focus back on the button; Tab and Shift+Tab close it at once and go on from the button. The items are not Tab stops (`tabIndex={-1}`), so a list costs one stop per row. A click opens it on the first item; a second click on the button closes it, and so does focus leaving with no press under way (a screen reader, another window).
- **Pointer.** A click elsewhere closes the menu once it lands, not on the press: closing on the press would shrink the row before the release, and a «Gerenciar» further down, opened while another is open, would move from under the pointer and lose its click. A press on an item or on the open button moves no focus (`mousedown` prevented): Safari and Firefox on macOS do not focus a clicked button and would send focus to the table's region, which closed the menu before the click.
- **Focus after a choice.** The menu closes and focus moves to the button before the action runs, so a `Dialog` the action opens returns focus to the button when it closes, confirmed or cancelled, and after a dialog that follows it (the temporary password).
- **Stable items.** Each `MenuAction` has an `id`, its key, unique in the menu and the same across renders. An item whose label follows a status shares one id between its labels («Desativar» and «Reativar» are `status` on «Pessoas»), so when a refetch flips the status the item stays the same element and focus stays on it, instead of falling to the page.
- **In the flow.** The menu opens under the button, inside its cell, and the row grows: a floating menu would be clipped by the `DataTable`'s scroll region, and at 320 px that region scrolls to it like to any cell. `className` gives the root a width that holds the widest item (`w-48` on «Pessoas»), so opening never reflows the table's columns. Nothing animates; the menu is there or not. Focus alone brings only its item into view, so a menu opened near the fold would hide its other items under it: after focusing the item, opening scrolls the whole menu into view, `scrollIntoView({ block: 'nearest', behavior: 'instant' })`, which moves nothing when the menu is already on screen (see "Motion").

### Dialog, ConfirmDialog and FormDialog (`src/components/`)

The kit's modal is the native `<dialog>` opened with `showModal()`, so the browser makes the rest of the page inert, which Tab then skips (it can still leave for the browser's own toolbar, as on any page), and draws the backdrop (`plant-black` at 85 %). Its surface is `panelClasses('action')` with 24 px padding, at most 512 px wide (`max-w-lg`) and 2 rem narrower than the viewport, so it reflows at 320 px, and at most 2 rem shorter than the viewport (`100dvh`). Mounted means open: the parent unmounts it to close it.

It is a column of three parts (decisions, 2026-12-10, «Layout stability»): the title, the body (`children`) and the footer (`footer`). When the dialog does not fit the window only the body scrolls (`min-h-0 flex-1 overflow-y-auto`), so the title and the buttons always stay in view, on a 360 × 640 phone and on a 1366 × 768 laptop alike. The footer is a wrapping row of buttons 24 px under the body, 12 px apart. With `onSubmit` the body and the footer are one `<form>` (`method="post"`, `noValidate`), so a submit button in the footer still submits it and Enter in a field still does. A dialog's own scroll is a fallback that a dialog built this way never uses.

- **A required dialog** is a `Dialog` without `onDismiss`: Escape does nothing and a close by the browser opens it again, so only its own action leads on. The nickname dialog of the first sign-in is the only one (decisions, 2026-12-10).
- `Dialog` (`Dialog.tsx`): an h2 title in `text-card-title` that names it (`aria-labelledby`), and `describedBy` for the text that says what it is about (one id, or several separated by spaces). Focus goes to `initialFocusRef` (or the title, `tabIndex={-1}`) on opening, and back to the control that opened it on closing; `returnFocusRef`, read when it closes, sends focus elsewhere when that control is about to go away (a deleted role's row: focus goes to «Novo cargo»). Escape fires `cancel`, which calls `onDismiss`. While `busy`, Escape is stopped on `keydown` before it becomes `cancel`; and since a browser may still close a modal by itself (Chromium does on a second Escape after a prevented `cancel`), the dialog listens to `close`: while busy it opens again, with focus where it started, otherwise it calls `onDismiss`. A click on the backdrop does nothing.
- `ConfirmDialog` (`ConfirmDialog.tsx`): the title is the question («Desativar a conta de Ana Souza?»), the message says what happens and describes the dialog, then the confirm button and a secondary «Cancelar», on which focus starts, since it changes nothing. The confirm button is primary, or `danger` with `tone="danger"` for an action that ends sessions or deletes («Desativar», «Redefinir senha», «Excluir»); focus starts on «Cancelar» either way. While the request runs, the confirm button keeps its place and reads its pending label («Desativando…»), and Escape and both buttons do nothing, so the answer always lands. A refusal shows in an alert box inside the body (`RequestAlert`: `panelClasses('alert')`, 16 × 12 px padding), in a region present from the first render, and the dialog stays open. With `errorMessages`, every refusal it can show, the box's room is kept from the first render, so the refusal never changes the dialog's height; every dialog of Início and Perfil passes it.
- `FormDialog` (`FormDialog.tsx`): a small form with the same rules: its fields and the request's alert in the body (`errorMessages` as `ConfirmDialog`'s), then, in the footer, the submit button (pending label while the request runs) and «Cancelar». Fields check on submit, with `TextField`'s `error` and focus on the first invalid field; when that field already has focus, its message goes to a screen-reader-only `alert` region, as on the login page (`useFieldAlert`, `src/components/useFieldAlert.ts`). A screen reader reads the button's pending label only where the button has focus, so a submit from a field (Enter) also writes it into a screen-reader-only `role="status"` region present from the first render, as the login form does with «Entrando…».

The live regions that must be read again even when their text repeats, the field alerts and the status lines written after an action, use `useLiveText` (`src/components/useLiveText.ts`): `clear` empties the region at once and `announceLater` writes the message in the frame after the one that drew it empty. A status written after a dialog closes («Conta de Ana Souza desativada.») so lands after focus went back to the page, and the move does not cut it off.

### NavItemLink (`src/components/NavItemLink.tsx`)

An item of an area's own row of navigation: its name on top and, under the current one, the 4 px `success-green` indicator (a border, so it survives forced colours); the current name is semibold `success-green`, and the router sets `aria-current="page"` on it, for its path or any path under it. Used by the «Gestão» area's own navigation. The main navigation is the side menu, which has its own items.

### SideMenu (`src/app/shell/SideMenu.tsx`)

The main navigation (decisions, 2026-12-09): one list of liquid glass in two layouts, switched at `md` (768 CSS px). It is the `nav` «Principal», inside the banner after the logo, so Tab reaches it after the skip link and before the content. The banner holds nothing else.

- **Look** (`glass-menu`, `src/styles/index.css`): `oglab-green`, `backdrop-filter: blur(22px) saturate(170%)` (with the `-webkit-` prefix), a 1 px `off-white` 18 % edge, an inset lit top and a soft drop shadow. The fill is 50 % only on the collapsed pill, which lies over the page's dark margin alone; on the phone's bar and the expanded pill, which lie over the content, it is 90 %, so the text keeps AA contrast whatever lies under it (see the contrast table, whose ratios take the content as unblurred, the worst case). Without `backdrop-filter`, or under `prefers-reduced-transparency: reduce`, the fill is solid `oglab-green`.
- **From `md`, the pill**: in the shell's grid, 20 px from the window's left edge, in the content's row: its top is level with the top of the first row of cards and its bottom with the bottom of the last, on every page and at any window height (owner, 2026-12-11; by structure, not by measured numbers: the banner is a subgrid of the shell, see "Container"). The nine areas spread over its height (`justify-between`) and the session group («Gestão», «Sair») sits at its foot. 32 px radius, 10 px padding, at least 6 px between items. Collapsed, 66 px wide, icons only; expanded, 236 px, each icon followed by its name and, under an unbuilt area, «Em breve» (`text-xs`, `green-gray`), under «Sair», the signed-in e-mail. Name and note fit the 44 px row (tight lines), so rows keep their height in both states and an item never moves under the pointer that opened the pill. The width animates over 0.25 s (none under reduced motion, see "Motion"); the name column has a fixed width (160 px), so text never reflows during it, and a long e-mail wraps anywhere, never truncated. Expanded, the pill overlays the content, which never moves.
- **Below `md`, the bottom bar**: always visible, fixed 12 px from the left and right edges and 16 px from the bottom plus the safe area, 30 px radius, 6 × 8 px padding, one row. Each tab is at least 62 px wide and 56 px tall, its icon above its name (11 px, medium), always shown; «Em breve» and the e-mail are not drawn there but stay in each item's accessible name or description (`sr-only`). The rule turns vertical (1 × 32 px). It never expands: hover, focus and taps change nothing.
- **Scroll**: the items scroll inside the menu when they do not fit, vertically on a short window's pill (at most 20 px from the window's top and bottom, `100dvh`, with a `100vh` fallback), sideways on the phone's bar, which never fits its eleven items at 390 px. The scroll never hands over to the page (`overscroll-behavior: contain`). The pill keeps a thin, faint scrollbar (`off-white` 35 %), and widens by its width (`--menu-scrollbar`, measured), so its items keep their 44 px; the bar hides its scrollbar. On either, an edge beyond which items lie gets a soft fade (`menu-fades`, from `data-more-start` and `data-more-end`, measured from the scroll): on the bar a 36 px mask on the items themselves (`mask-image`, none in forced colours), on the pill an overlay. Items never shrink. The current item is brought into view on every page, at once, by the menu's own scroll (never the page's): on the bar it is centred (owner, 2026-12-11), on the pill brought to the nearest edge; and a focused item is brought into view by the browser as Tab moves; the focus ring is drawn inside the item (`-outline-offset-2`), so the scroll never clips it.
- **«Início»** links to the home page (`/`, the shell's index route) and is current only there (`NavLink` with `end`), not on every page under it (decisions, 2026-12-10).
- **Items**, in order: the nine areas (Início, Academia OG, Discussões, Diários, Comunidade, Canais, Política, Biblioteca, Parceiros), a 1 px rule, then «Gestão» for an admin only and «Sair». Each holds a 22 px stroke icon (stroke 1.8, `MenuIcon`, `src/app/shell/MenuIcon.tsx`, inline SVG, `aria-hidden`) in a 44 px box (44 × 28 px on the bar). A built area is a router link (`MenuLink`): `off-white`, with a 10 % `off-white` hover tint; the current one (`aria-current="page"`, for its path or any path under it) is semibold `og-gold` on the opaque `menu-current-fill`, inside a 1 px `og-gold` 45 % inset ring. An unbuilt area is the menu's unavailable pattern (see "Unavailable, two patterns").
- **Names in every state**: on the collapsed pill, the names and notes are `sr-only`, never removed, so every item keeps its accessible name; the width is presentation only, which is why no control carries `aria-expanded`: nothing is ever hidden from assistive technology, and a `nav` or a list cannot own that state.
- **Opening and closing the pill**: a mouse hover opens it and leaving closes it; focus entering it opens it and focus leaving closes it (except while the mouse still hovers it, as after a click on a link); Escape closes it wherever focus is, and focus stays put (the next focus move inside opens it again). On touch (the last pointer down was a finger or a pen, as on a tablet from `md`) a tap on the pill toggles it, a tap on a link closes it as the page changes, a tap on «Sair» leaves it as it is, and a tap outside closes it; the focus a tapped link takes on some browsers does not open it.
- **Above and below**: `z-20`, below the skip link (`z-30`) and Client View (`z-50`, which also makes the banner inert).

### IconButton (`src/components/IconButton.tsx`)

A round icon-only button: 44 px (`md`) or 36 px (`sm`, beside a message bubble, where the row's 44 px target holds it), a 12 % `off-white` fill, `off-white` icon. Its name is `label` (`aria-label`), shown on hover and focus as a tooltip under it or above it (`tooltip`), hidden from assistive technology. With `pressed` it is a toggle (`aria-pressed`) and, pressed, `og-gold` with `plant-black` icon: «Fixar no início». The gear (`gearOutline`, `src/components/gearIcon.ts`) is the toothed gear of the Diários prototype, shared with `MenuIcon`'s «settings».

### Toast (`src/components/Toast.tsx`)

A short notice after an action that leaves nothing on screen to carry it («Diário criado.», «Mensagem apagada.», «Denúncia enviada»). A filled `off-white` pill with `plant-black` text, centred at the window's foot (above the phone's menu bar, 24 px from the bottom from `md`), fixed over the page, so it never moves anything. Its `role="status"` region exists from the first render; `useToast()` writes it (with `useLiveText`, so a repeated notice is read again) and it clears after 4 s. It takes no pointer and holds no control. A page that uses it wraps itself in `ToastProvider`.

### SessionUser (`src/app/shell/SessionUser.tsx`)

The side menu's last group, after the rule, while signed in: «Gestão» for an admin only (a `MenuLink`, current on every `/gestao` page), then «Sair». «Sair» is a button named by its label alone (`aria-labelledby`) and described by its note, the e-mail, read as «Conectado como …» (the prefix is screen-reader only). The «Gestão» link only serves the UI: `/admin` checks the admin role on every request.

«Sair» waits for the server (`useSignOut`, `src/features/auth/useSignOut.ts`, shared with `SignOutButton`): it reads «Saindo…» in place while the request runs, and the person lands on `/entrar` only once the server confirmed. When it does not, the session stays, the item reads «Sair» again with focus still on it, and an `alert` after it says «Não foi possível sair agora. Verifique a conexão e tente de novo.», inserted with its text and inserted anew on a repeated failure, so it is read again. In the menu the alert is drawn outside the scroll (a slot of the menu, `MenuAlertSlotContext`), so the scroll never clips it: on the phone's bar, a `text-sm` `off-white` note on solid `oglab-green` standing above the bar; on the pill, `text-sm` under the items, drawn while the pill is expanded (it is, as the press just happened) and `sr-only` when it collapses. On a panel (`SignOutButton`, a secondary button, `/trocar-senha`) it is an `ErrorMessage` without `onRetry`, because «Sair» itself is the way to try again.

Keyboard order: the skip link, the side menu's built areas («Início», then Academia OG once routed), «Gestão» for an admin, «Sair», then the content. Unbuilt areas are never focus stops.

### StatusBadge (`src/components/StatusBadge.tsx`)

A static pill: `forest-green` fill, 1 px border in the tone's colour, 14 px semibold text. Tones are named by role, and the text always carries the meaning (EXP-03):

| Tone | Role | Colour | Used for |
|---|---|---|---|
| `muted` | Nothing started yet, or not in use | `green-gray` | "Não iniciado", «Inativa» (an account) |
| `standard` | An ordinary state | `success-green` | "Em andamento", "Concluído", "Agendada", «Ativa» (an account) |
| `emphasis` | Happening now | `og-gold` | "Ao vivo" |

A badge is never the only carrier of a state a screen reader needs: where it stands alone, the status region beside it says the same in words («A aula está ao vivo.», screen readers only).

### ProgressBar (`src/components/ProgressBar.tsx`)

A `progressbar` with its value, named uniquely on the page ("Progresso de Fundamentos OG"). The track is `forest-green` with an `action-green` outline; the fill is `success-green`. The percent is also shown as text next to the badge.

### CardList (`src/features/academia/CardList.tsx`)

A list of cards; `columns` (2, 3 or 4) sets the count on wide windows. Entrance sections use 3; the lessons of mockup 02 will use 4.

## Unavailable, two patterns

Something designed but not built never looks available (NAV-02), and its state never rests on colour (EXP-03).

1. Side menu area (`MenuUnavailable`, `src/app/shell/SideMenuItem.tsx`): plain text, icon and name in `green-gray`, with "Em breve" under the name once the pill is expanded (read by screen readers in every state; on the phone's bar, read only). Never a link, a button or a focus stop, with no pointer or hover cue. The profile page has no item: it opens from the avatar (see "Mosaic").
2. Card action (`UnavailableAction`): a `Button` with `unavailable`, followed by a note in the person's words that says what is coming ("Em breve: página do curso"). The note describes the button (`aria-describedby`). Course cards use it until the course page exists.

Live class cards are no longer unavailable: their page exists, so their action is a `ButtonLink` («Ver aula ao vivo» on a live class, «Ver detalhes» on a scheduled one) described by the card's title (`aria-describedby` to the title's id, never an `aria-label`), so three cards' links stay distinct in a list of links. The link only opens the page; «Entrar na aula» on the page is the only "Entrar" (owner, 2026-11-28).

Either way the card itself is never interactive: no link around it, no `role="button"`, no hover and no pointer cue. Only its footer action may lead somewhere.

## Login page

`/entrar` (`src/features/auth/LoginPage.tsx`) has no banner and no side menu (owner, 2026-11-28), like `/trocar-senha` after it. Its layout, `AuthLayout` (`src/features/auth/AuthLayout.tsx`), is one `main`, vertically and horizontally centred, holding a `Panel` at most 448 px wide (`max-w-md`) that starts with the logo (`BrandMark`). The login page then puts, in order, the h1 «Entrar» (`text-display`), the notice when there is one, the form, and the help text in `green-gray` with no link.

- On arrival, focus moves to the h1, a `PageTitle` like on every page (see "Focus"); the keyboard then goes E-mail, Senha, Manter conectado, Entrar. When there is a notice, the h1 is described by it (`aria-describedby`), so «Sua sessão expirou…» or «Você saiu da sua conta.» is read with the title after a session ends or «Sair».
- «Manter conectado» is a `CheckboxField` after «Senha», unchecked, with the hint «Por até 7 dias neste navegador. Não marque em computador compartilhado.».
- A failed sign-in shows one `alert` `Panel` at the top of the form, its text in `role="alert"`; the server's text is never shown and the fields keep their values.
- Field errors use `TextField`'s `error`; focus moves to the first invalid field, which reads its message. When that field already has focus (Enter in an empty field), moving focus announces nothing, so the form writes the message into a screen-reader-only `role="alert"` region that exists from the first render. The form empties the region first and writes the message in the frame after the one that drew it empty, so a repeated error is a change the screen reader reads again.
- While the request is pending the button reads «Entrando…» and stays focusable. Nothing spins and nothing moves. A screen reader reads the new name only where the button has focus, so when the form is sent from a field (Enter), a screen-reader-only `role="status"` region, present from the first render, says «Entrando…» until the request ends.
- While the session is being restored (a reload asks og-lab-be's refresh route), «Verificando acesso…» (`RestoringStatus`, text only, no spinner) stands where the form goes. On the login page it sits under the h1, between the notice and the help text, in a block that keeps about the form's height (`place="login"`, `min-h-87.5`, 350 px), so the centred panel does not jump when the form replaces it. The guard of every private page shows it in the same `AuthLayout`, under the logo, with no h1 and no form to make room for, so its block is about 200 px (`place="gate"`, `min-h-50`); the tab then reads «Verificando acesso · OGLAB» until the private page names itself.
- When the restore gets no answer it can trust (`restoreFailed`: 403, 429, 5xx, a timeout, offline), `RestoreFailedPanel` stands in the same place, with the same reserved height, on every route, `/entrar` included: an `alert` `Panel` «Não foi possível verificar seu acesso agora.», a primary «Tentar novamente» described by it, and a secondary «Entrar com e-mail e senha». «Tentar novamente» keeps its place and reads «Verificando acesso…» while it asks; a new failure inserts the alert again, so it is read again. «Entrar com e-mail e senha» sends nothing and shows the form, keeping `voltar`; since the path may not change, the login page's h1 takes focus on every change of the session's state (`PageTitle`'s `focusKey`), so focus never stays on a button that went away.

## Recovery page

`/esqueci-senha` (`src/features/auth/ForgotPasswordPage.tsx`) is the third screen in `AuthLayout`: the h1 «Esqueci minha senha», described by its intro, then «E-mail», the security check, «Enviar link» and «Voltar para o login». It follows the login form's patterns (field errors, the screen-reader-only alert and status regions, «Enviando…», one `alert` `Panel` for the server's refusal).

- **The security check** (`TurnstileWidget`) is a `role="group"` named by its visible label «Verificação de segurança», between the e-mail and the button, so the keyboard reaches it in order. Cloudflare Turnstile draws its own frame inside it, in its dark theme and in pt-BR; that frame is Cloudflare's, like the room's frame is Zoom's. The box keeps the widget's height (65 px) while it loads, so nothing jumps, and «Carregando a verificação…» shows in `green-gray` `text-sm` as a status. Below 300 px of width (320 px screens) it draws Turnstile's compact widget, otherwise the flexible one, which fills the column.
- **Sent without passing the check**: no request; the group takes focus (`tabIndex={-1}`, the kit's ring with a keyboard) and is described by «Conclua a verificação de segurança antes de enviar.» in `alert-red` `text-sm` under it, and the alert region reads it.
- **The check fails to load** (no site key, blocked, offline, 15 s without an answer): the widget's box gives way to an `ErrorMessage`, «Não foi possível carregar a verificação de segurança. Confira sua conexão e tente novamente.», with «Tentar novamente». **The challenge fails** in the widget: «A verificação de segurança não funcionou. Tente novamente.», whose «Tentar novamente» asks for a fresh challenge.
- **og-lab-be refuses the token**: the form's `alert` `Panel` says «A verificação de segurança expirou ou não foi aceita. Faça a verificação de novo e envie outra vez.», and the widget is reset. It is reset after every answer, since a token serves one request.
- The links into and out of the page load a new document, which carries the page's own CSP (docs/decisions.md, 2026-12-09); they look and behave like any `TextLink` or `ButtonLink`.

## Password change page

`/trocar-senha` (`src/features/auth/ChangePasswordPage.tsx`) is the second screen in `AuthLayout`, with no banner and no side menu: the h1 «Trocar senha», described by «Sua senha atual é temporária. Crie uma senha sua para continuar.» and by the account line «Conta: …» (the label in `green-gray`, the e-mail after it, wrapping anywhere), then «Nova senha» (hint «Pelo menos 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial.») and «Repita a nova senha», both `type="password"` with `autoComplete="new-password"`, «Salvar senha», a secondary «Sair» under the form, and the help text «Precisa de ajuda? Fale com a equipe OGLAB.» in `green-gray`, as on the login page. While a change is pending, the guard sends every private page here, keeping `voltar`.

- It follows the login form's patterns: field errors with focus on the first invalid field and the screen-reader-only alert region, one `alert` `Panel` for the server's refusal («Escolha outra senha: esta não pode ser usada. Evite senhas comuns, seu nome ou seu e-mail.»), «Salvando…» on the button and in a status region when sent from a field.
- Paste and password managers always work: no `maxLength`, no paste blocking; a phrase too long gets «Essa senha é longa demais. O limite é de 72 caracteres; letras com acento e emojis contam como mais de um.». The form also holds the account's e-mail in a hidden, read-only `autoComplete="username"` field, so a password manager files the new password under the right account.
- The new password never reaches the query client: like the login's credentials, it travels through a ref.

## Gestão

The staff area (`src/features/gestao/`, `/gestao`), for admins only: anyone else gets the not-found page, with no `/admin` request. Every screen starts with `GestaoHeader`: the `PageHeader` (h1 and subtitle), then the area's own `nav` «Gestão» of `NavItemLink`s, Pessoas, Cargos, Acesso às aulas ao vivo and Denúncias, with `aria-current` on the current one. «Denúncias» is in the mosaic look, two tiles under the header (see "Diários").

- **Layout of a list.** «Pessoas» and «Cargos» share one order: the primary action («Nova pessoa», «Novo cargo»), the list's h2 in `text-section` semibold («Contas», «Cargos cadastrados», a focus target with `tabIndex={-1}`), its two status lines, then the table. On «Pessoas» the search comes first and «Nova pessoa» after it: from `lg` beside it, level with the input, and below `lg` on its own line, so no offset is left over when the row would wrap.
- **Tables.** Both lists are a `DataTable`. Status is text: a `StatusBadge` «Ativa» (`standard`) or «Inativa» (`muted`), plus «Troca de senha pendente» in `green-gray` `text-sm`; an account without a name shows «Sem nome», and the admin's own row «(você)». A person's actions sit behind one «Gerenciar» per row (owner, 2026-12-01), a `MenuButton` named by the person's name and e-mail (the e-mail alone for an account without a name), 192 px wide (`w-48`, room for «Redefinir senha» on one line): «Editar nome», «Editar cargos», «Desativar» or «Reativar» (one item whose label follows the status) and «Redefinir senha». Whatever the action, once its dialog closes, confirmed or cancelled, focus is on that row's «Gerenciar». On the admin's own row the menu holds only «Editar nome» and «Editar cargos»; «Sua conta», plain `green-gray` text under «Gerenciar», stands in for the others (the server refuses both anyway) and describes the button. A role's actions stay on its row, described by the role's name: a secondary «Renomear» and a `danger` «Excluir»; on `admin`, «Cargo do sistema» in plain `green-gray` text stands in their place. «Desativar», «Redefinir senha» and «Excluir» are `danger` at their entry point (the menu item, the row's button) and on their dialog's confirm button (owner, 2026-12-01); every other action is secondary. A person's roles open with «Editar cargos», in a dialog titled «Editar cargos de …».
- **States.** Each list has a `role="status"` line present from the first render: «Carregando contas…» or «Carregando cargos…», then the count («4 contas.», «Nenhuma conta encontrada para «x».», «3 cargos.»). «Pessoas» waits for the roles as well as the accounts: until both arrive there is no table, no «Nova pessoa» and no dialog, so a role set is never shown, or sent, from a list of roles that has not arrived. A confirmed action writes its result into a second status line («Conta de Ana Souza desativada.»), a frame after the dialog closed (`useLiveText`): the answer is the database's state, so the row is updated from it at once and the list is read again. A failed read is one `ReadFailure` (`src/features/gestao/ReadFailure.tsx`), an `ErrorMessage` with «Tentar novamente», which reads again whatever failed; except a 403, «Sua conta não tem acesso à gestão.», which trying again cannot fix. «Tentar novamente» first sends focus to the list's h2 (the page's h1 on «Acesso às aulas ao vivo»), as `AcademiaSection` does, because the failure is hidden while the read runs again and the status line says «Carregando…»; a new failure inserts the alert anew, so it is read again.
- **Search and pages.** «Buscar» is a `form role="search"` whose term goes to the address (`?busca=`), so Back and Forward keep it. The field stays the same element throughout: Enter keeps focus in it, Back and Forward refill it only while focus is elsewhere, and «Limpar busca» (a `TextLink` that goes away with the term) empties it and moves focus into it. Below `sm` the field takes its line and «Buscar» and «Limpar busca» the next; from `sm` they share one line that never wraps, level with the input. «Página X de Y» with «Anterior» and «Próxima» (`?pagina=`, secondary `ButtonLink`s) appears only when there is more than one page, each link only where it leads somewhere; a page change sends focus to the list's h2 «Contas», which «Página X de Y» describes, since the link that was used may be gone.
- **Writes.** Every change goes through a `ConfirmDialog` or a `FormDialog`. A role set (a person's, a class's) carries the set the screen showed; when someone changed it meanwhile, the dialog or form reads the current set again, shows it, and says «Os cargos mudaram enquanto você editava. Confira e salve de novo.» In a person's roles the `admin` box carries a hint: «Dá acesso à Gestão.», or, on the admin's own account, «Sem este cargo, você perde o acesso à Gestão.». A deletion that would leave a live class with no role is refused before any request, in a `Dialog` that names those classes and links to «Acesso às aulas ao vivo»; when the server refuses one the screen's list did not foresee, the dialog says so in a neutral sentence until the list read again names the classes.
- **«Acesso às aulas ao vivo».** One `Panel` per class that has not ended, holding a form: a `fieldset` whose `legend` holds the class's h2 in `text-card-title` semibold, its title and date («História e cultura · 16 nov · 18h00»), so the group's name and the page's outline agree; it is described by the rule in force, always in words («Aberta a todas as contas ativas.» or «Só para: Turma 2026.»). Then the role boxes (`RoleCheckboxes`, every box enabled for an admin) and a secondary «Salvar», described by the class's h2, with its own alert and status. Saving with no box checked asks first: «Sem cargos marcados, a aula fica aberta a todas as contas ativas.»; a failure there stays inside that dialog, which stays open, while a stale set closes it and shows the current set in the form. When the list is read again (after any save, another class's included), a form with no edit in progress takes the class's current set, so its rule in words is never an old one; an edit in progress keeps its boxes.

### The one-time temporary password

After «Nova pessoa» or «Redefinir senha», `TemporaryPasswordDialog` (`src/features/gestao/TemporaryPasswordDialog.tsx`) shows the temporary password once, in a `Dialog` titled «Senha temporária de …» and described by «Esta senha aparece só agora. Entregue à pessoa pelo canal combinado; no primeiro acesso ela cria uma senha própria. Vale por 7 dias.», which starts with «Conta criada.» after «Nova pessoa»; a reset of an inactive account adds «A conta continua desativada: a pessoa só consegue entrar depois de «Reativar».», which describes the dialog too.

- The password stands alone on a line in a 1 px `action-green` box, `text-card-title` semibold with wider letter spacing, never translated or spell-checked (`translate="no"`), with «Senha temporária:» before it for screen readers only. Only the password itself selects as one word (`select-all` on its own span), so a copy never carries that prefix. The alphabet has no look-alikes (`0 O 1 l I`).
- «Copiar senha» (primary, first) writes it to the clipboard and says «Senha copiada.» in a status line under it, emptied and written again a frame later, so a second copy is read again; when the clipboard refuses, «Não foi possível copiar. Selecione a senha e copie.» in `alert-red`, where success stays `green-gray`. «Fechar» (secondary) or Escape closes it; only then does the page's status say «Conta de … criada.» or «Senha de … redefinida.», so nothing talks over the password.
- It lives only in this dialog's state while it is open: the write hands it over and returns nothing, so it is never in the query cache, a mutation's variables or data, the URL or a log, and closing the dialog forgets it.

## Section states

`AcademiaSection` gives each section its own states (ESTADO-01 to ESTADO-03), driven by its query:

- A `role="status"` region exists from the first render and only its text changes: "Carregando cursos…" (visible), then "Cursos carregados" (screen readers only) when the cards arrive, or the empty message (visible). Never simulated cards, skeletons or spinners.
- While loading, the section body keeps a minimum height of about one row of cards, so the next section does not jump.
- On error: an `alert` Panel with a pt-BR message and a secondary "Tentar novamente" button described by that message. The server's text is never shown.
- "Tentar novamente" moves focus to the section's h2 (`tabIndex={-1}`) before the error panel unmounts, so focus never drops to the page body.
- Requests time out after 10 s, getting the access token included. Only a network failure or a 5xx is retried, once; a 4xx, a timeout or a body outside the contract goes straight to the error state. A 401 runs one refresh of the session: when it succeeds the sections read again, otherwise the session ends (the person goes to `/entrar` with "Sua sessão expirou…"). A 403 `password-change-required` sends the person to `/trocar-senha`.

## Live class page

`/academia/aula-ao-vivo/:id` (`src/features/live/`), mockup 04. The spec (`docs/specs/live-class-zoom.md`, «Page») holds every state and its exact text; this section holds the patterns.

### Layout

- Below the `PageHeader` (back link, the class title as h1, «Aula ao vivo · 12 nov · 19h00»), a grid of three columns from `lg`: «Sala da aula» spans two, «Chat da aula» one. Both are `Panel as="section"` with an h2 in `text-card-title` and the same structure: the h2, then their content in a column with a 16 px gap. Before joining, the chat panel only says «O chat da aula abre junto com a sala.»; it never shows a fake chat or input.
- «Sala da aula» holds, in this order: the static badge, the status region, the alert, the panel's own button and its note. The button keeps one place in every state, so focus stays on it when «Entrar na aula» turns into «Entrando…». A status with no visible text is screen-reader only (`sr-only`), so it takes no gap.
- With the room open, the chat panel goes (Zoom's chat lives in the room) and «Sala da aula» shrinks to one row across the three columns: the h2, the badge and the status, with a 12 px vertical padding. The room follows it.
- The frame host, on a computer (Component View), is `panelClasses('action')` with no padding, as tall as the viewport less 8 px (`calc(100dvh − 0.5rem)`), never under 20rem from `lg`, nor under 30rem below it, where the room stacks the chat under the video.
- **The one scroll to the room** (owner, 2026-11-29; UX-R N1). A 1366 × 768 laptop screen leaves the browser a viewport of 625 to 660 px, where a frame below the header ended under the fold with Zoom's controls. So when the room opens and takes focus, the page scrolls once, putting the host's top 4 px under the viewport's top (`scroll-mt-1`): the room fills the viewport, Zoom's controls are on screen, and the back link, the title and the compact row stay just above, one scroll away. The 4 px at each end keep the ring outside the host's edge on screen. `revealRoom` (`src/features/live/revealRoom.ts`) does it with `scrollIntoView({ block: 'start' })`, instant under `prefers-reduced-motion: reduce` and smooth otherwise (see "Motion").
  - Once per entry: a later status (the waiting room, the class, «Reconectando…») never scrolls again; a new entry («Entrar de novo») does.
  - It moves the view, never focus: the frame takes focus with `preventScroll` just before it and keeps it, its ring included.
  - It does not run when the person moved focus elsewhere during the join (their view stays with their focus), nor in Client View, which already covers the viewport.
- Before the room opens, the compact row's place still follows mockup 04: it starts where the stage starts, at about 296 px from the top in `xl` against the stage's 292 px on the mockup's 1536 × 1024 grid.

### Client View band

On a phone or tablet (Client View, chosen at the click) the room covers the viewport, under a thin band in `oglab-green`, 55 px tall (`py-1` around the 46 px button and a 1 px transparent bottom border, with the status on up to two lines beside it): the room's short status in `off-white` `text-sm`, in its own `role="status"` («Conectando…», «Você está na sala de espera.», «Você está na aula.», «Reconectando…»), and a `bar` button «Sair da sala». The band wraps (`flex-wrap`): the status grows from a basis of 8rem (`grow basis-32`), and when large text leaves it less than that beside the button, the button moves under the status, at the right (`ml-auto`), so «Sair da sala» never leaves the screen (175% text at 320 px, criterion 19.7). The border is invisible in the tokens' colours and shows the band's edge in forced colours (see "Forced colours"). The band and the frame form one fixed layer; while it is open everything else on the page is `inert` (`inertOutside` in `src/features/live/inertOutside.ts`: every sibling along the way to `<body>`), so the layer behaves as a modal: no focus, click or live region reaches what lies under it. «Sair da sala» leaves the room as a close would (state 13). Exiting needs no confirmation; criterion 19 watches whether people leave by accident.

### The room boundary

- Zoom's UI inside the frame is not ours: its colours, type, motion and texts are Zoom's, in pt-PT until the pt-BR overrides land. Our tokens stop at the frame's edge.
- The room's documents (`room/index.html`, `room/left.html`) have no Tailwind and no inline style: they link `room/src/room.css` in their head (render-blocking, so the frame still never flashes white). It mirrors `plant-black` (`#101510`) as their background with `color-scheme: dark`, and a test fails if the token and the mirror differ. They carry the app's reduced-motion rule, which reaches Zoom's UI since it renders in that document, with transitions at 0.01ms instead of 0s, so Zoom's own code still gets the `transitionend` it may wait for; and their `lang` follows the language Zoom actually loaded (`pt-PT`, or `en` when it fell back).
- Our side shows every state of the room in its own panel, in pt-BR; the room shows no OGLAB text of its own.

### Async feedback

Text only: nothing spins, pulses or counts down.

- «Entrando…» while the join request is out: the button's new label, and the status region for a screen reader that is not on the button.
- «Conectando à sala da aula…» once the request is accepted and the room loads; the waiting text on `waiting`; «Você está na aula.» only once the room reports `connected`. Nothing claims the person is in the class before that.
- «Verificando…» while «Verificar de novo» reads the list, in the same status region, then the class's text again; a failed read says so there. Only the read the button starts speaks: a background read, such as on window focus, stays silent.

### Focus on the live page

- The h1 on arrival, as on every page.
- The frame when the room is accepted, but only if focus is still on the panel's button, its h2 or nowhere: a person who moved elsewhere while waiting keeps their place. Client View always takes focus, since the rest of the page turns inert. The frame takes it without scrolling; on a computer the page then brings the room into view once (see "Layout").
- The h2 «Sala da aula» (a `Panel` `headingRef`) whenever focus would drop to `<body>`: when the frame goes (a final status or «Sair da sala», after the page's `inert` is released) and when the panel's button goes away (a refusal, no room origin, a class that is no longer listed or has ended). «Tentar novamente», which goes with its alert, moves focus there first. «Entrar de novo», after an expired access as after a closed room, is the panel's own button: focus stays on it as it turns into «Entrando…».
- The frame host shows the kit's ring (2 px `og-gold`) while focus that came from the keyboard is in the frame: outside its edge on a computer and 2 px inside it in Client View, where the edge is the screen's. Like every ring of the kit, it shows after a keyboard activation (Enter on «Entrar na aula», Tab or Shift+Tab into the frame) and not after a pointer click or tap. See "A frame's ring" below.

### A frame's ring

No engine matches `iframe:focus-visible`, and `:focus-within` on the host matches only in Chromium and lights up after a click too (T9; UX-R N2), so CSS alone cannot draw a frame's ring. `src/features/live/frameFocusRing.ts` gives it in Chromium, Firefox and WebKit alike:

- `trackInputModality(document)` keeps the last input's modality for the document, as the browsers' own `:focus-visible` heuristic does: a key press without Alt, Ctrl or Meta makes it the keyboard, a pointer press the pointer. It runs from the app's start (`roomMeetingClientFactory`), since the key or click that joins comes before the frame exists.
- `followFrameFocus(host, frame)` sets `data-frame-focus-visible` on the host when focus enters the frame (`document.activeElement` is the frame, read on the frame's `focus`, the document's `focusin`, a tick after the window's `blur`, and through `check()` right after the client's own `frame.focus()`) and the modality is the keyboard, and removes it when focus leaves. A press inside the frame never reaches the page, so the pointer moving into the frame (`pointerover`) counts as the pointer. Only a change of focus decides, so the ring stays while focus stays in the frame.
- The host draws it with the attribute variant: `data-frame-focus-visible:outline-2 data-frame-focus-visible:outline-og-gold`, plus `outline-offset-2` on a computer or `-outline-offset-2` in Client View.

A new frame of ours, if one ever comes, uses the same pair rather than a `:has()` rule.

## Mosaic

The look of Início, Diários (the public pages included), Denúncias and Perfil, approved by the owner on 2026-12-09 ([decisions.md](decisions.md)). The [final screens plan](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN) holds every screen and state on desktop and phone; this section holds the rules, not the pixels. Older screens (Academia OG, «Gestão»'s existing pages) move to it when they are next reworked.

- **Tiles.** A page is a grid of tiles: corner radius 32 px, padding 20 px, 10 px between tiles, **no drop shadow**. A whole tile may be a link; then it gets the focus ring and its hover lift turns off under `prefers-reduced-motion`.
- **Tile fills.** Green `#1F6B35`, deep green `#2F5D46`, gold `#C9A24A` and, for the dark tile, `forest-green` (owner, 2026-12-11: filled, with no border; it was `#16201A` with a `#2D4D3A` border). Text is `off-white` on the greens and `#16201A` (`tile-dark`) on gold. Inner elements are filled too (`plant-black` at 25 to 60 %: notice rows, chips, the nickname warning, empty states' icons), never outlined.
- **Inner elements are pills**: corner radius 22 px and 44 px tall (the target size), for buttons, fields, list rows, chips that act, and message bubbles. Static chips may be 32 px.
- **Desktop height.** From `md` the grid is exactly the height left under the banner and the page never scrolls (see "Layout stability", «No page scroll»); on phones the tiles stack and the page scrolls.
- **Distribution inside tiles** (owner, 2026-12-11). Each row starts at its content's height (`minmax(0, auto)`), never an equal split. The grid always fills the content row, so the tiles' top and bottom are level with the side menu: the room left goes to the tile with a list (the notice board), or, where no tile has a list («Perfil»), is shared equally by the rows (auto rows stretch), and a column's last tile reaches the bottom («Senha» spans both rows). No room stays empty under a column. Inside a stretched tile the fields stay at the top and the footer («Salvar», the message line; «Pronome»'s options with «Salvar») sits at its base (`mt-auto`). «Pronome» puts its options and «Salvar» on one row when they fit. Each tile's action sits at its foot, on the right («Ver todos», «Salvar», «Trocar senha»), and every tile has the same inner spacing (20 px, 16 px on a short window). No tile should be more than about a third empty at 1024 px and wider.
- **Empty states** (`TileEmptyState`, `src/components/Tile.tsx`): an icon in a 44 px round fill, the sentence («Nenhum feed fixado.») and one line of guidance, centred in the tile's room, never a strip at the top with the rest empty.
- **No obvious tiles.** No tile exists only to say what the page already says: no tile for a section title, a counter or a tip. A page's h1 may be visually hidden when the tiles name themselves.
- **The new-content dot** is gold (`#E6C36A`, drawn with `og-gold`), 10 px, always with hidden text for screen readers («, tem novidade»).
- **Tokens and components** (built with Início and Perfil, decisions 2026-12-10 and 2026-12-11): `tile-green`, `tile-deep-green`, `tile-gold` and `tile-dark` (text on gold) in `src/styles/index.css`; `Tile`, `TileTitle`, `TilePlaceholder` and `TileEmptyState` (`src/components/Tile.tsx`), a tile with a transparent border, so forced colours keep its edge. The grid is 12 columns from `md`; below `md` the tiles stack.
- **Text with links** (`LinkifiedText`, `src/components/LinkifiedText.tsx`): notices and the community rules are plain text; each `http`/`https` URL becomes a link that shows the URL itself, opens in a new tab with `rel="noopener noreferrer nofollow ugc"` and says «(abre em nova aba)» to screen readers. Line breaks are kept. A summary (the notice tile) shows the text plain, cut at two lines.
- **Long fields** (`TextAreaField`): `TextField`'s look and rules for several lines, with a live count of its limit under it («120 de 500 caracteres», «, acima do limite» in semibold `og-gold` when over, since `alert-red` falls under 4.5:1 on a filled dialog), which describes it; never a `maxlength`.
- **The account menu** (`AccountMenu`, `src/app/shell/AccountMenu.tsx`; owner, 2026-12-11): the avatar, 44 px, `tile-green`, the initials of the first and last words of the name (or the e-mail's first letter), at the banner's top right, after the side menu in Tab order. It is a disclosure button named «Conta» (`aria-expanded`) that opens a `forest-green` menu under it with the link «Perfil» and the radio group «Fonte de leitura» («Padrão (Roboto)», «OpenDyslexic»; see "Type"). Escape closes it with focus back on the avatar; a press outside, focus leaving or following «Perfil» closes it. On `/perfil` the avatar wears an `og-gold` ring.
- **The rules button**: an icon button 44 px round, named «Regras da comunidade», with a visual tooltip hidden from assistive technology; while acceptance is pending, an `og-gold` dot (CanvasText in forced colours) and the description «, aceite pendente».

Measured contrast (WCAG 2.x ratios): `off-white` on `#1F6B35` 5.94, on `#2F5D46` 6.87, on `#16201A` 15.19; `green-gray` on `#16201A` 9.11; `#16201A` on `#C9A24A` 6.97; the gold tile against `plant-black` 7.70.

## Diários

The members' screens of [specs/diaries.md](specs/diaries.md), as the owner approved them on 2026-12-11 ([decisions.md](decisions.md)); `src/features/diarios/`.

- **Layout.** From `md` a 12-column grid of one row as tall as the content row: the list tile (`tile-deep-green`, five columns) and the diary tile (dark, seven columns); each scrolls inside (`scroll-inside`), never the page. Below `md` one tile per screen: the list (the page scrolls; its body keeps at least 320 px, so its states never change its height) or the diary, exactly the window's height less the banner and the menu bar (`100dvh` minus `--diary-chrome`).
- **The list.** «Diários» and «Novo diário» (pill, `success-green`), the search (a filled field, `role="search"`) and the segmented «Todos» / «Meus diários» (`aria-pressed`, an invisible semibold copy keeping each width). A row is a link (`aria-current="page"` when open, an `og-gold` inset ring) with «@apelido · dd/mm/aaaa», the gold pin chip («Fixado», shown from `lg`), the name with the new-content dot, and the strain and visibility chips. The next page loads as the end comes into view; a status line counts the rows for screen readers.
- **The diary.** The header: the name (h2), the pin toggle and, for the owner, the gear; for an admin who is not the owner, «Apagar diário» instead. Under it «por @apelido» and the chips, one line that scrolls sideways on a phone. Then the feed, a focusable region «Mensagens», and the text box.
- **The feed.** A day divider (dd/mm/aaaa between two rules) above each day's first message; a message is the avatar (36 px, initials of the nickname) and the bubble (22 px radius), both in the author's tone with «@apelido», the time and the text, «(editada)» after an edit. The actions are `sm` `IconButton`s beside the bubble (over its top right corner on a phone), `opacity-0` until the row is hovered or holds focus; a tap focuses the row. Opening, it is at the bottom; older pages load above without moving what the reader sees.
- **Authors' tones** (`src/features/diarios/authorTones.ts`; owner, 2026-12-11). Every author has a bubble colour of their own, the same in every diary and on every reload: a stable hash of the `@apelido` (djb2 with MurmurHash3's finaliser, lower-cased) picks one of eight dark, filled tones, each a token mixed toward `plant-black` (`info-blue` 36 %, `info-blue` + `alert-red` 40 %, `alert-red` 40 %, `alert-red` + `og-gold` 38 %, `og-gold` 30 %, `success-green` 40 %, `info-blue` + `success-green` 40 %, `tile-green` 70 %). The avatar wears the same tone. Each keeps the `off-white` text and the `green-gray` time at 4.5:1 or more (`authorTones.node.test.ts` measures them from `index.css`); colour is never the only cue, since every bubble names its author. The reader's own messages take their tone like anyone's, with no tint of their own: only their actions («Editar», «Apagar») tell them apart, as before. The members' feed, the public feed and «Denúncias» share it.
- **The text box.** A filled pill that grows from 44 to 132 px with its text, then scrolls; Enter sends, Shift+Enter breaks the line. The line under it takes no room until it shows the count from 3,500 characters («3.600 de 4.000 caracteres») or an error; then the feed gives way to it inside the tile, which keeps its size (owner, 2026-12-11: an exception to «Reserved room for messages», whose reserved line was about three lines tall at 320 px in OpenDyslexic).
- **The public pages** (`src/features/diarios/public/`; owner, 2026-12-11). The same two tiles, read-only, in a frame of their own (`PublicShell`): the banner holds «OG LAB» as plain text and nothing else, no side menu, menu bar, avatar or «Entrar». The list tile is «Diários públicos» with the search and rows of `@apelido · dd/mm/aaaa`, the name and the strain chips (no visibility chip, no pin); the diary tile has the name, «por @apelido · dd/mm/aaaa», the strains, the feed and, at its foot, «Diário público, somente leitura.» in `green-gray`. No action appears on a message. On a phone the diary is the window's height less the banner (`100dvh` minus `--public-chrome`), with «‹ Diários públicos» to go back. The only links are the rows and that back link.
- **«Denúncias»** (`src/features/gestao/reports/`): under «Gestão»'s header, the same 5 + 7 columns from `md`, as tall as the room left: «Denúncias abertas» (deep green), rows whose text is cut at two lines (`line-clamp-2`), with «@apelido · diário · dd/mm/aaaa HH:MM» and the count in an `alert-surface` round badge (its number read as «, N denúncias»); and «Mensagem denunciada» (dark), the bubble, a two-column `dl` («Diário», «Autor», «Enviada em», «Primeira denúncia», «Denúncias», «Denunciada por») scrolling inside a focusable region, and the actions at the foot: «Ignorar» (secondary), «Excluir mensagem» (`danger`, with a `ConfirmDialog`), «Suspender @apelido» (secondary, a `FormDialog` with the three durations as radio buttons, «Motivo» as a `TextAreaField` and «Excluir a mensagem também»), or, for an admin author, a `green-gray` note instead. On a phone the list and the message are separate screens.
- **Início's «Diário fixado»**: the whole gold tile is one link (its name is «Diário fixado» and the diary's name, the rest its description); strain chips on gold are `tile-dark` at 14 % and the new-content dot is `tile-dark`, since gold would not show on gold.
- **Dialogs.** «Novo diário» and «Configurações do diário» are `FormDialog`s: the name, «Genéticas» as removable chips with «Adicionar» (Enter adds), «Público por link»; the settings add the public link with «Copiar link», its room kept while the diary is for members only, and «Apagar diário». A stale save reloads the fields in the same open dialog with the message.

## Layout stability

Decided on 2026-12-10 ([decisions.md](decisions.md), «Layout stability»), after the owner saw «Pronome salvo.» make the profile's pronoun tile taller on a wide desktop. Nothing on a page changes size or jumps while it is used: saving, failing, typing, a reading that arrives, is empty or fails, a dialog that opens. Desktop and phone alike.

- **Reserved room for messages.** Every status line («Pronome salvo.», «Aviso publicado.», «Regras aceitas.»), every request alert and every field error has its room from the first render, empty until it is written. `ReservedMessage` (`src/components/ReservedMessage.tsx`) lays out the visible message and an invisible copy of every message the slot can show in one grid cell, so the slot is as tall as the longest of them at the current width, whatever the width. The copies' text is CSS-generated from `data-text` (`content: attr(data-text)`), `visibility: hidden` and `aria-hidden`: never seen, read, found by the browser's search or by a test's `getByText`. The live region (`role="status"` or `role="alert"`) is the visible layer, present from the first render, so writing into it is still announced. Each list of messages lives next to the code that produces them (`displayNameErrorMessages`, `nicknameErrorMessages`, `newPasswordErrorMessages`, `profileFailureMessages`, `noticeTitleMessages`, `longTextMessages`, `homeFailureMessages`), and a contract test checks that every message the code can return is in its list.
- **One message line per tile form.** A mosaic form's request alert and status line share one cell (`FormMessages` in `ProfilePage.tsx`), sized for the longest of both; a field with no room of its own (the pronoun's chips, the new password with its checklist) shows its error in the same cell. The cell shares a row with the buttons when the tile is wide enough. On a tile the alert is a filled pill (`rounded-[1.375rem]`, `alert-surface`, no border), like the tile's other inner elements. Messages are `text-sm`, so a slot is one small line for most messages.
- **What changes looks never changes size.** A checked pronoun chip turns semibold, and an invisible semibold copy of its name keeps the chip as wide in both states, so the row never wraps differently. The password checklist swaps marks of the same width. A button's pending label («Salvando…») may change its width, never its height.
- **Placeholders as tall as the content.** While a reading loads, a tile is drawn with its loaded layout: the real title and labels, still `TilePlaceholder` bars of the inputs' and buttons' sizes, and the same reserved rooms (Perfil). Where the content's height varies, the body keeps the room of its fullest state in every state: the notice board's body is at least three 92 px notice rows and «Ver todos» tall while loading, with three notices, with one, empty or failed, and each notice row is at least 92 px (a one-line title over a two-line summary). An admin's «Novo aviso» keeps its room, invisible, while the board loads.
- **Dialogs scroll inside.** See "Dialog": the title and the buttons are pinned and only the body scrolls; a dialog's field errors and request alert keep their room, so a refusal never resizes or re-centres it. A long text inside a dialog (the community rules) may scroll in its own focusable region.
- **No horizontal scroll, no sideways shift.** No page scrolls sideways at any width from 320 px. Below `md`, where the page scrolls, it keeps its scrollbar's room (`scrollbar-gutter: stable` on `html`), so content that grows past the fold never narrows the page and moves it sideways; from `md` the page never scrolls, so no room is kept.
- **No page scroll from `md`** (owner, 2026-12-10). From 768 CSS px the whole screen fits the window at any common height (1366 × 768, 1280 × 720, 1024 × 768 included): the shell is `100dvh`, and `document.documentElement.scrollHeight` never passes `innerHeight`. Each page shares the height left under the banner between its parts (the mosaic's grid rows; on «Gestão» the table or list takes what the header leaves, `flex-1`), and content that grows (the notices, a table's rows, the live classes, later the diaries) scrolls inside its own card or region (`scroll-inside`: `overflow-y: auto`, `overscroll-behavior: contain`, a thin faint scrollbar, and `position: relative`, so screen-reader-only text inside is placed against the card and never stretches the page). A table's headers stay in view while its rows scroll. The sign-in panels are at most the window's height and scroll inside when it is shorter. On a window under 896 px tall (`short:` variant) spacing tightens: the banner's top, the gap under it, tiles' padding (16 px) and gaps, fields' inner gaps. `main` scrolls only as a last resort, so a screen not yet built for this is never cut off; the browser check below fails it. Below `md` the page scrolls as before. Dialogs keep their own inner scroll.
- **Widths and heights tested.** Every change to a page checks 360, 768, 1024, 1366, 1440 and 1920 CSS px wide, and short windows (1366 × 768, 1024 × 700, and 360 × 640 for dialogs): no horizontal scroll, no page scroll from 768 px, the side menu level with the cards, each dialog inside the viewport with its title and buttons visible, and every tile the same size before and after each status, error and reading.
- **Automated checks.** Component tests read what decides a height, since jsdom lays nothing out (`src/test/layoutStability.ts`): `expectStableLayout` fails when the shape of a tile or dialog changes around its reserved slots (an element or a text that appears or goes away; screen-reader-only, hidden and out-of-flow elements aside) or when a shown message has no copy in its slot. `npm run test:layout` (`config/layoutAudit.cli.ts`) checks the real sizes with no dependency: it starts the dev server with the mocks on port 5199, drives the installed Chrome (or `CHROME_PATH`) over the DevTools protocol through every screen and mock scenario at 360 × 740, 768 × 1024, 1024 × 700, 1024 × 768, 1054 × 775, 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080, and fails on a page or `main` that scrolls from 768 px, on any sideways scroll, and on a «Perfil» tile that changes size when a status or errors show. It is not part of `npm run check` or CI yet.

## Focus

Every focusable element shows a 2 px `og-gold` outline with a 2 px offset on `:focus-visible` (11.06:1 on `plant-black`, 7.23:1 on `oglab-green`, 9.22:1 on the collapsed side menu). In the menu the ring is drawn inside the item (offset −2 px), so the menu's scroll never clips it. Targets of a programmatic focus (the page h1 on arrival, the section h2 on retry, a panel h2 when its controls go) show it too when the person uses a keyboard. A frame takes the ring on its host instead (`data-frame-focus-visible`, see "A frame's ring" under "Live class page"). The skip link "Pular para o conteúdo" is the first focus stop from the top of the page.

When a control that holds focus goes away, focus moves to the nearest heading that stays (the section's or the panel's h2, `tabIndex={-1}`), never to `<body>`; when inert content returns, it is released before that focus moves.

Arrival, one mechanism for every page: the h1 is a `PageTitle` (`src/components/PageTitle.tsx`, `tabIndex={-1}`), which takes focus when the page appears and whenever the path changes. A screen reader then announces the new page, and focus never drops to `<body>` after a navigation: a link, a redirect, signing in or out, the not-found and error pages included. `PageHeader` and the login page use it; a new page does too.

One exception, on purpose: the skip link's target, `<main id="conteudo" tabIndex={-1}>` in `src/app/shell/AppShell.tsx`, shows no ring (`focus:outline-none`). It is not a control and takes no action, and the next Tab enters the content, where every stop shows the ring.

## Motion

Nothing pulses, blinks, shimmers or moves to grab attention: the "Ao vivo" badge is static, nothing autoplays, and there are no celebration animations or sounds. Under `prefers-reduced-motion: reduce` a global rule (`src/styles/index.css`) cuts any animation to a single frame and turns transitions off (`transition-duration: 0s`); future motion must also be meaningful without it. Transitions go to 0s rather than 0.01ms because `transition-property` defaults to `all`: at any duration above zero every style change on the page becomes a one-frame transition, and a layout read in that frame sees the old layout (T9 caught the live page's scroll to the room landing 24 px low, the compact row's old padding). A transition of 0s never fires `transitionend`, so no app code waits for that event: under reduced motion it would never come. The live class room's documents carry the same rule, except that their transitions stay at 0.01ms, because Zoom's own code, which renders there, may wait for it (see "The room boundary").

The side menu's pill changes width over 0.25 s as it opens and closes, in answer to the person's hover, focus or tap; under reduced motion the global rule makes it instant, and nothing waits for its end.

Our movements are two scrolls, each once, in answer to the person's own action, never repeating. A scroll's `behavior` option overrides CSS, so the code sets it itself. The menu's own list jumping to the current item on a new page is not one of them: it is instant, inside the menu, and moves nothing else.

- The live page's scroll to the room as it opens (see "Live class page", "Layout"): it only shows where the room went, once per entry. The code reads the media query: `instant` under reduced motion, `smooth` otherwise.
- A `MenuButton`'s scroll that brings its whole menu into view as it opens (see "MenuButton"), only as far as the nearest edge (`block: 'nearest'`) and nothing when the menu is already on screen. Always `instant`, whatever the media query: it reveals what the click just opened, and a glide would only delay the items under the fold.

## Forced colours

In forced-colours mode (Windows contrast themes) the browser replaces the tokens with system colours. This is the only exception to "§8 tokens only".

- Panels, buttons, badges and the progress track keep their borders, which the browser repaints in a system colour; disabled buttons turn `GrayText`. A `danger` button loses its red and its hover fill like any other: its label («Desativar», «Excluir») is the signal.
- Indicators are drawn with borders, never with backgrounds alone, because forced colours remove backgrounds. The current item of an area's own navigation has a 4 px bottom border; the side menu's current item, whose ring is a shadow that forced colours drop, gets a 2 px outline there instead, besides its semibold name and `aria-current`.
- The menu turns `Canvas` with a `CanvasText` edge and rule, and loses its blur, shadows and edge fades.
- A surface told apart only by its fill gets a transparent border, which the browser paints in a system colour: the Client View band's 1 px bottom border, its edge against the room.
- The progress fill opts out with `forced-color-adjust: none` and uses `Highlight`, so the value stays visible.

Autofill is not an exception: browsers paint an autofilled field in their own colours, so `TextField` paints it back with tokens under the `autofill:` variant, an inset `plant-black` box shadow over the browser's fill and an `off-white` `-webkit-text-fill-color` (both through `var(--color-…)`).
