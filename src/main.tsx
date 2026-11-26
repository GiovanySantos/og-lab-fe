import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import './styles/index.css';

// No server exists yet: in development MSW serves the academy v1 contract.
if (import.meta.env.DEV) {
  const { startMockWorker } = await import('./mocks/browser');
  await startMockWorker(window.location.search);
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
