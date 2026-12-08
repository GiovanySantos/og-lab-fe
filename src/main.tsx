import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import type { MeetingClientFactory } from './features/live/meetingClient';
import './styles/index.css';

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

const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App meetingClient={devMeetingClient} />
  </StrictMode>,
);
