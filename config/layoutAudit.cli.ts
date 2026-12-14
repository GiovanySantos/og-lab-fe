// `npm run test:layout`: the «No page scroll» rule (decisions, 2026-12-10) checked in a real
// browser, with Node's own type stripping and no dependency. It starts the Vite dev server with
// the mocks on its own port, drives the Chrome installed on the machine (or `CHROME_PATH`) over
// the DevTools protocol, and opens every screen at every size below. It fails when, from 768 CSS
// px, the page or `main` scrolls; when any page scrolls sideways; or when a save or an error
// changes a tile's size on «Perfil» («Layout stability»). Long content scrolling inside its card
// is allowed.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const vitePort = 5199;
const debugPort = 9339;
const base = `http://127.0.0.1:${String(vitePort)}`;

/** «Northern Lights no armário», the mocks' first diary (`contracts/diaries/v1/diaries.default.json`). */
const diaryScreen = '/diarios/3b9e7c21-4a5f-4d8e-b6c0-1f2a3d4e5f60';

/** A public diary, and a members-only one, which the public page shows as not found. */
const publicDiaryScreen = '/public/diaries/3b9e7c21-4a5f-4d8e-b6c0-1f2a3d4e5f60';
const privateDiaryScreen = '/public/diaries/8c1d2e3f-5a6b-4c7d-9e8f-0a1b2c3d4e5f';

/** «Denúncias»: @bruno's message, an admin's, which offers no suspension. */
const adminReportScreen = '/gestao/denuncias/00000000-0000-4000-8000-0000000000e7';

/** «Fundamentos OG», the mocks' first course, with a cover (`contracts/academy/v1/course.default.json`). */
const courseScreen = '/academia/cursos/0b6f5a52-5f0e-4a53-9d3c-2f1f6f7a1c01';

/** Screens with the mocks' scenarios (README, «Cenários»). */
const screens: readonly string[] = [
  '/perfil?session=remember',
  '/?session=remember',
  '/?session=admin&rules=pending',
  '/?session=remember&profile=unnamed',
  '/?session=remember&profile=new',
  '/?session=remember&notices=empty',
  '/?session=remember&notices=error',
  '/?session=remember&rules=none',
  '/?session=remember&rules=error',
  '/diarios?session=remember',
  `${diaryScreen}?session=remember`,
  `${diaryScreen}?session=remember&diaryWrites=error`,
  `${diaryScreen}?session=admin`,
  '/diarios?session=remember&diaries=empty',
  '/diarios?session=remember&diaries=error',
  '/diarios?session=remember&diaries=many&messages=many',
  '/diarios?session=remember&messages=empty',
  '/diarios?session=remember&messages=error',
  '/academia?session=remember',
  '/academia?session=remember&courses=empty&liveClasses=empty',
  '/academia?session=remember&courses=error&liveClasses=error',
  `${courseScreen}?session=remember`,
  `${courseScreen}/aulas/1a000005-1111-4111-8111-000000000005?session=remember`,
  `${courseScreen}/aulas/1a000008-1111-4111-8111-000000000008?session=remember&videos=error`,
  '/academia/cursos/nao-existe?session=remember',
  '/academia?session=teacher',
  '/academia/agenda?session=admin',
  '/academia/agenda/7c000001-3333-4333-8333-000000000002?session=admin',
  '/academia/agenda?session=teacher',
  '/academia/agenda/7c000001-3333-4333-8333-000000000001/sala?session=teacher',
  '/academia/agenda/7c000001-3333-4333-8333-000000000002/sala?session=admin',
  '/academia/agenda/7c000001-3333-4333-8333-000000000001/sala?session=teacher&schedule=error',
  '/academia/agenda?session=admin&schedule=empty',
  '/academia/agenda?session=admin&schedule=not-set-up',
  '/academia/agenda?session=admin&schedule=error',
  '/gestao?session=admin',
  '/gestao/cursos?session=admin',
  '/gestao/cursos?session=admin&courses=empty&videos=not-set-up',
  '/gestao/cursos?session=admin&courses=error',
  '/gestao?session=admin&reports=empty',
  '/gestao?session=admin&admin=error',
  '/gestao/pessoas?session=admin',
  '/gestao/denuncias?session=admin',
  `${adminReportScreen}?session=admin`,
  '/gestao/denuncias?session=admin&reports=empty',
  '/gestao/denuncias?session=admin&reports=error',
  '/?session=remember&pinned=none',
  '/public/diaries',
  publicDiaryScreen,
  // Eight authors, one with a 20-character nickname: no nickname may break, at 320 px included.
  `${publicDiaryScreen}?messages=many`,
  `${diaryScreen}?session=remember&messages=many`,
  privateDiaryScreen,
  '/public/diaries?public=empty',
  '/public/diaries?public=many',
  '/public/diaries?public=error',
  '/public/nao-existe',
  '/entrar',
  '/esqueci-senha',
  '/trocar-senha?session=must-change',
  '/nao-existe?session=remember',
];

/** Every screen in the app's font and in OpenDyslexic, the reading option (decisions, 2026-12-11). */
const fonts = ['default', 'dyslexic'] as const;

/** Phone, tablet, laptops (short ones included) and desktops. */
const sizes: readonly (readonly [number, number])[] = [
  [320, 640],
  [360, 740],
  [768, 1024],
  [1024, 700],
  [1024, 768],
  [1054, 775],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];

function chromePath(): string {
  const candidates = [
    process.env['CHROME_PATH'],
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
  ];
  const found = candidates.find((path) => path !== undefined && path !== '' && existsSync(path));
  if (found === undefined) {
    throw new Error('No Chrome found: install Google Chrome or set CHROME_PATH.');
  }
  return found;
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms);
  });

async function waitFor<T>(what: string, attempt: () => Promise<T | undefined>, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const value = await attempt();
      if (value !== undefined) {
        return value;
      }
    } catch {
      // Not ready yet.
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${what}.`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** A DevTools protocol session on one page. */
class Page {
  private nextId = 0;
  private readonly pending = new Map<number, (message: Record<string, unknown>) => void>();

  // A plain field, not a parameter property, which Node's type stripping cannot run.
  private readonly socket: WebSocket;

  private constructor(socket: WebSocket) {
    this.socket = socket;
    socket.addEventListener('message', (event) => {
      const message: unknown = JSON.parse(String(event.data));
      if (isRecord(message) && 'id' in message) {
        this.settle(message['id'], message);
      }
    });
  }

  static async open(url: string): Promise<Page> {
    const socket = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener('open', () => {
        resolve();
      });
      socket.addEventListener('error', () => {
        reject(new Error('Could not reach Chrome'));
      });
    });
    return new Page(socket);
  }

  /**
   * Hands a reply to the request that awaits it. The reply's `id` is only compared with the ids
   * this page sent, never used to look a function up; an id it never sent fails the audit.
   */
  private settle(id: unknown, message: Record<string, unknown>): void {
    for (const [sentId, resolve] of this.pending) {
      if (sentId === id) {
        this.pending.delete(sentId);
        resolve(message);
        return;
      }
    }
    throw new Error(`Chrome replied to a request this audit never sent (id ${JSON.stringify(id)}).`);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    this.nextId += 1;
    const id = this.nextId;
    return new Promise((resolve) => {
      this.pending.set(id, resolve);
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  /** Runs `expression` in the page and returns its JSON value. */
  async evaluate(expression: string): Promise<unknown> {
    const reply = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    const result = reply['result'];
    const inner = isRecord(result) ? result['result'] : undefined;
    return isRecord(inner) ? inner['value'] : undefined;
  }

  close(): void {
    this.socket.close();
  }
}

/** A flag set on a screen's window just before the audit leaves it. */
const leavingMark = '__layoutAuditLeaving';

/** What the page looks like now: its scroll, `main`'s, and the screen's readiness. */
const probe = `(() => {
  const root = document.documentElement;
  const main = document.querySelector('main');
  const busy = document.title === '' || document.title.startsWith('Verificando') ||
    [...document.querySelectorAll('[role="status"]')].some((node) => /Carregando/.test(node.textContent ?? ''));
  return {
    ready: !busy,
    title: document.title,
    pageHeight: root.scrollHeight,
    viewHeight: window.innerHeight,
    pageWidth: root.scrollWidth,
    viewWidth: root.clientWidth,
    mainOverflow: main === null ? 0 : main.scrollHeight - main.clientHeight,
    wrappedNicknames: [...document.querySelectorAll('[data-nickname]')].filter((node) => {
      const lineHeight = Number.parseFloat(getComputedStyle(node).lineHeight);
      return node.getClientRects().length > 1 || node.getBoundingClientRect().height > lineHeight * 1.5;
    }).map((node) => node.textContent ?? ''),
  };
})()`;

interface Measure {
  readonly ready: boolean;
  readonly title: string;
  readonly pageHeight: number;
  readonly viewHeight: number;
  readonly pageWidth: number;
  readonly viewWidth: number;
  readonly mainOverflow: number;
  /** Nicknames drawn over more than one line: a nickname never breaks inside itself. */
  readonly wrappedNicknames: readonly string[];
}

function asMeasure(value: unknown): Measure | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const { ready, title, pageHeight, viewHeight, pageWidth, viewWidth, mainOverflow, wrappedNicknames } = value;
  if (
    typeof ready !== 'boolean' ||
    typeof title !== 'string' ||
    typeof pageHeight !== 'number' ||
    typeof viewHeight !== 'number' ||
    typeof pageWidth !== 'number' ||
    typeof viewWidth !== 'number' ||
    typeof mainOverflow !== 'number' ||
    !Array.isArray(wrappedNicknames)
  ) {
    return undefined;
  }
  return {
    ready,
    title,
    pageHeight,
    viewHeight,
    pageWidth,
    viewWidth,
    mainOverflow,
    wrappedNicknames: wrappedNicknames.filter((text): text is string => typeof text === 'string'),
  };
}

/** The sizes of the tiles of «Perfil» and Diários, to compare before and after an action. */
const tileSizes = `JSON.stringify([...document.querySelectorAll('main section')].map((tile) => {
  const box = tile.getBoundingClientRect();
  return [Math.round(box.width), Math.round(box.height)];
}))`;

/** Actions on «Perfil» that show a status or errors: none may change a tile's size. */
const profileActions: readonly { readonly name: string; readonly script: string }[] = [
  {
    name: 'saving the pronoun',
    script: `[...document.querySelectorAll('main section')].find((tile) => tile.textContent.startsWith('Pronome'))?.querySelector('button[type="submit"]')?.click()`,
  },
  {
    name: 'submitting an empty password form',
    script: `[...document.querySelectorAll('main section')].find((tile) => tile.textContent.startsWith('Senha'))?.querySelector('button[type="submit"]')?.click()`,
  },
];

/** The text box's value as typing would set it, so React sees it. */
const typeInComposer = (text: string) => `(() => {
  const box = document.querySelector('main textarea');
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  if (box !== null && setValue !== undefined) {
    setValue.call(box, ${JSON.stringify(text)});
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
})()`;

const sendFromComposer = `document.querySelector('main form button[type="submit"]')?.click()`;

/** Actions on a diary that show a count or an error: none may change a tile's size. */
const diaryActions: readonly { readonly name: string; readonly script: string }[] = [
  { name: 'sending an empty message', script: sendFromComposer },
  { name: 'typing near the limit', script: typeInComposer('a'.repeat(3600)) },
  { name: 'typing over the limit', script: typeInComposer('a'.repeat(4001)) },
  { name: 'sending a message', script: `${typeInComposer('Mensagem do teste de layout.')}, ${sendFromComposer}` },
];

/**
 * The panel's dialogs (M1 to M9), each opened by the button that opens it, then, for the
 * confirmations, by the button in that dialog; none may scroll its body on a laptop
 * (1366 × 768, 1280 × 720) or wider. Each is closed again with «Cancelar» or «Fechar».
 */
const gestaoDialogs: readonly { readonly name: string; readonly clicks: readonly string[] }[] = [
  { name: 'Nova pessoa', clicks: ['Nova pessoa'] },
  { name: 'Pessoa', clicks: ['^Ana Souza'] },
  { name: 'Redefinir senha', clicks: ['^Ana Souza', '^Redefinir senha$'] },
  { name: 'Desativar', clicks: ['^Ana Souza', '^Desativar$'] },
  { name: 'Cargo', clicks: ['^Turma 2026'] },
  { name: 'Cargo recusado', clicks: ['^Turma 2026', '^Excluir cargo$'] },
  { name: 'Acesso às aulas ao vivo', clicks: ['^Acesso ›'] },
  { name: 'Mensagem denunciada', clicks: ['^Vendo sementes'] },
  { name: 'Suspender', clicks: ['^Vendo sementes', '^Suspender @'] },
];

/** Whether the panel shows a button for each dialog's first click. */
const panelReady = `(() => {
  const texts = [...document.querySelectorAll('main button')].map((node) => node.textContent.trim());
  return ${JSON.stringify([...new Set(gestaoDialogs.flatMap((dialog) => dialog.clicks.slice(0, 1)))])}.every((pattern) => texts.some((text) => new RegExp(pattern).test(text)));
})()`;

/** Clicks the last open dialog's button, or the page's, whose text matches `pattern`. */
const clickButton = (pattern: string) => `(() => {
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const scope = dialogs.at(-1) ?? document.querySelector('main');
  const button = [...(scope?.querySelectorAll('button') ?? [])].find((node) => new RegExp(${JSON.stringify(pattern)}).test(node.textContent.trim()));
  button?.click();
  return button !== undefined;
})()`;

/** How far the open dialogs' bodies scroll; an empty list when none opened. */
const dialogOverflow = `[...document.querySelectorAll('dialog[open] [data-dialog-body]')].map((body) => body.scrollHeight - body.clientHeight)`;

/** Closes every open dialog with its «Cancelar» or «Fechar», the topmost first. */
const closeDialogs = `(() => {
  for (const dialog of [...document.querySelectorAll('dialog[open]')].reverse()) {
    [...dialog.querySelectorAll('button')].find((node) => /^(Cancelar|Fechar)$/.test(node.textContent.trim()))?.click();
  }
})()`;

function check(size: readonly [number, number], path: string, measure: Measure): string[] {
  const [width] = size;
  const where = `${String(size[0])}×${String(size[1])} ${path}`;
  const problems: string[] = [];
  if (measure.pageWidth > measure.viewWidth) {
    problems.push(`${where}: scrolls sideways (${String(measure.pageWidth)} > ${String(measure.viewWidth)} px).`);
  }
  if (width >= 768 && measure.pageHeight > measure.viewHeight) {
    problems.push(`${where}: the page scrolls (${String(measure.pageHeight)} > ${String(measure.viewHeight)} px).`);
  }
  // On a phone a diary is exactly the window's height between the banner and the menu bar.
  if (width < 768 && (path.startsWith('/diarios/') || path.startsWith('/public/diaries/')) && measure.pageHeight > measure.viewHeight) {
    problems.push(`${where}: the diary is taller than the window (${String(measure.pageHeight)} > ${String(measure.viewHeight)} px).`);
  }
  if (measure.wrappedNicknames.length > 0) {
    problems.push(`${where}: a nickname breaks over lines (${measure.wrappedNicknames.join(', ')}).`);
  }
  if (width >= 768 && measure.mainOverflow > 0) {
    problems.push(`${where}: main scrolls by ${String(measure.mainOverflow)} px; scroll inside a card instead.`);
  }
  return problems;
}

async function run(): Promise<string[]> {
  const profileDir = mkdtempSync(join(tmpdir(), 'oglab-layout-'));
  const children: ChildProcess[] = [];
  try {
    children.push(
      spawn(join(appDir, 'node_modules', '.bin', 'vite'), ['--port', String(vitePort), '--strictPort', '--host', '127.0.0.1'], {
        cwd: appDir,
        stdio: 'ignore',
      }),
    );
    children.push(
      spawn(
        chromePath(),
        ['--headless=new', `--remote-debugging-port=${String(debugPort)}`, `--user-data-dir=${profileDir}`, '--no-first-run', 'about:blank'],
        { stdio: 'ignore' },
      ),
    );
    await waitFor('the dev server', async () => ((await fetch(base)).ok ? true : undefined));
    const socketUrl = await waitFor('Chrome', async () => {
      const targets: unknown = await (await fetch(`http://127.0.0.1:${String(debugPort)}/json`)).json();
      const list: readonly unknown[] = Array.isArray(targets) ? targets : [];
      const page = list.find((target) => isRecord(target) && target['type'] === 'page');
      return isRecord(page) && typeof page['webSocketDebuggerUrl'] === 'string' ? page['webSocketDebuggerUrl'] : undefined;
    });
    const page = await Page.open(socketUrl);
    await page.send('Page.enable');
    await page.send('Runtime.enable');

    const problems: string[] = [];
    for (const font of fonts) {
      // The reading font is read from this device's storage before the first render.
      await page.send('Page.navigate', { url: `${base}/entrar` });
      await waitFor('the sign-in page', async () => ((await page.evaluate('document.readyState')) === 'complete' ? true : undefined));
      await page.evaluate(font === 'dyslexic' ? `localStorage.setItem('oglab.readingFont', 'dyslexic')` : `localStorage.removeItem('oglab.readingFont')`);
      for (const size of sizes) {
        await page.send('Emulation.setDeviceMetricsOverride', { width: size[0], height: size[1], deviceScaleFactor: 1, mobile: false });
        for (const path of screens) {
          // Marks the screen being left: `Page.navigate` answers before that document goes, and a
          // reading of it would pass for the new screen, whose tiles may still be placeholders.
          await page.evaluate(`window.${leavingMark} = true`);
          await page.send('Page.navigate', { url: base + path });
          await waitFor(`${path} to replace the last screen`, async () => {
            const left = await page.evaluate(`window.${leavingMark} === undefined && document.readyState === 'complete'`);
            return left === true ? true : undefined;
          });
          const measure = await waitFor(`${path} to load`, async () => {
            const value = asMeasure(await page.evaluate(probe));
            return value?.ready === true ? value : undefined;
          });
          // A last frame for fonts and late readings.
          await sleep(400);
          problems.push(...check(size, `${path} (${font})`, asMeasure(await page.evaluate(probe)) ?? measure));

          if (path === '/gestao?session=admin' && size[0] >= 1280) {
            // Every tile's list has arrived, so each dialog's first button is there to click.
            await waitFor('the panel lists', async () => {
              const found = await page.evaluate(panelReady);
              return found === true ? true : undefined;
            });
            for (const dialog of gestaoDialogs) {
              let opened = true;
              for (const pattern of dialog.clicks) {
                opened = opened && (await page.evaluate(clickButton(pattern))) === true;
                await sleep(300);
              }
              const overflow = await page.evaluate(dialogOverflow);
              const bodies = Array.isArray(overflow) ? overflow.filter((value): value is number => typeof value === 'number') : [];
              if (!opened || bodies.length === 0) {
                problems.push(`${String(size[0])}×${String(size[1])} ${path} (${font}): the dialog «${dialog.name}» did not open.`);
              } else if (bodies.some((value) => value > 0)) {
                problems.push(`${String(size[0])}×${String(size[1])} ${path} (${font}): the dialog «${dialog.name}» scrolls (${bodies.join(', ')} px).`);
              }
              await page.evaluate(closeDialogs);
              await sleep(200);
              await page.evaluate(closeDialogs);
              await sleep(200);
            }
          }

          const actions =
            path.startsWith('/perfil') && size[0] >= 768 ? profileActions : path.startsWith('/diarios/') ? diaryActions : [];
          if (actions.length > 0) {
            // The tiles, and a diary's text box, are drawn before the first action is measured.
            await waitFor(`${path} tiles`, async () => {
              const ready = await page.evaluate(
                `document.querySelectorAll('main section').length > 0 && (!location.pathname.startsWith('/diarios/') || document.querySelector('main textarea') !== null)`,
              );
              return ready === true ? true : undefined;
            });
            for (const action of actions) {
              const before = await page.evaluate(tileSizes);
              await page.evaluate(action.script);
              await sleep(800);
              const after = await page.evaluate(tileSizes);
              if (before !== after) {
                problems.push(`${String(size[0])}×${String(size[1])} ${path} (${font}): ${action.name} changed a tile's size (${String(before)} → ${String(after)}).`);
              }
            }
          }
        }
      }
    }
    page.close();
    return problems;
  } finally {
    for (const child of children) {
      child.kill();
    }
    rmSync(profileDir, { recursive: true, force: true });
  }
}

const problems = await run();

if (problems.length > 0) {
  console.error(`The layout audit found ${String(problems.length)} problem(s):\n- ${problems.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log(
    `No page scroll from 768 px, no sideways scroll, stable tiles, «Gestão»'s dialogs unscrolled from 1280 px: ${String(screens.length)} screens × ${String(sizes.length)} sizes × ${String(fonts.length)} fonts.`,
  );
}
