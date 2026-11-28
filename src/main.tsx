import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// First of the app's modules: it shows a DEV auth configuration error before App reads it.
import './devAuthCheck';
import { App } from './app/App';
import { readDevAuthSource } from './features/auth/authConfig';
import type { MeetingClientFactory } from './features/live/meetingClient';
import './styles/index.css';

let devMeetingClient: MeetingClientFactory | undefined;

// No server exists yet: in development MSW serves the academy v1 contract, and the auth mock
// unless the local Supabase is configured. If the worker cannot start, the app still renders
// and the sections show their error state.
if (import.meta.env.DEV) {
  const source = readDevAuthSource(import.meta.env);

  try {
    const mocks = await import('./mocks/browser');
    devMeetingClient = mocks.devMeetingClient(window.location.search);
    await mocks.startMockWorker(window.location.search, source);
  } catch (error) {
    console.warn('Mock Service Worker did not start; API requests will fail.', error);
  }
}

const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App meetingClient={devMeetingClient} />
  </StrictMode>,
);
