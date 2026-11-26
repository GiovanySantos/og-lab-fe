import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import './styles/index.css';

// No server exists yet: in development MSW serves the academy v1 contract. If the
// worker cannot start, the app still renders and the sections show their error state.
if (import.meta.env.DEV) {
  try {
    const { startMockWorker } = await import('./mocks/browser');
    await startMockWorker(window.location.search);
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
    <App />
  </StrictMode>,
);
