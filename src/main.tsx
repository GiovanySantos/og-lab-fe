import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { BetaReporter } from './features/beta/BetaReporter';
import { startJournal } from './features/beta/journal';
import { outboxStorage } from './features/beta/outbox';
import { startInstallPrompt } from './features/instalar/installApp';
import { isPublicPagePath } from './features/diarios/public/publicPaths';
import type { MeetingClientFactory } from './features/live/meetingClient';
import { startErrorReporting } from './lib/clientErrors';
import { applyReadingFont, readReadingFont } from './lib/readingFont';
import './styles/index.css';

const membersApp = !isPublicPagePath(window.location.pathname);

// The closed beta's «caixa-preta» (docs/specs/beta.md) starts before anything else of the members'
// app, so it records the app's own start and keeps recording when the app fails.
if (membersApp) {
  startJournal(window);
  // Chrome may hand its install prompt as the page loads: kept for «Instalar» (installApp.ts).
  startInstallPrompt(window);
}

// The reading font chosen on this device, applied now and awaited before the first render, so
// the page is never laid out in Roboto and then again in OpenDyslexic.
const readingFontReady = applyReadingFont(readReadingFont());

let devMeetingClient: MeetingClientFactory | undefined;

// In development MSW serves the contracts (`npm run dev`), or only the courses, which og-lab-be
// has no route for yet (`npm run dev:be`, mode `be`, read here and nowhere else). If the worker
// cannot start, the app still renders and the sections show their error state.
if (import.meta.env.DEV) {
  try {
    const mocks = await import('./mocks/browser');
    devMeetingClient = mocks.devMeetingClient(window.location.search);
    await mocks.startMockWorker(window.location.search, import.meta.env.MODE === 'be' ? 'be' : 'mock');
  } catch (error) {
    console.warn('Mock Service Worker did not start; API requests will fail.', error);
  }
}

await readingFontReady;

// The closed beta's strip, tab and report, in their own root outside the app's: when the app's
// tree breaks, the report still opens and sends. Not on the public pages, read by visitors.
const betaElement = document.getElementById('beta');
const betaBanner = document.getElementById('beta-banner');
if (membersApp && betaElement !== null && betaBanner !== null) {
  createRoot(betaElement).render(
    <StrictMode>
      <BetaReporter bannerHost={betaBanner} storage={outboxStorage()} />
    </StrictMode>,
  );
}

const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

// The public pages (`/public/…`) load their own app, in its own chunk, without the session or the
// members' area; anything else loads the members' app (decisions, 2026-12-11).
if (!membersApp) {
  const { PublicApp } = await import('./app/PublicApp');

  createRoot(rootElement).render(
    <StrictMode>
      <PublicApp />
    </StrictMode>,
  );
} else {
  const { App } = await import('./app/App');

  // A member's browser errors go to og-lab-be for «Dados» (contracts/telemetry/v1/).
  startErrorReporting(window);

  createRoot(rootElement).render(
    <StrictMode>
      <App meetingClient={devMeetingClient} />
    </StrictMode>,
  );
}
