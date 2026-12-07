import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { V0App } from './app/v0/V0App';
import './styles/index.css';

// The published v0 (docs/decisions.md, 2026-12-07): the shell and a home page, with no sign-in,
// no request to og-lab-be and so no mock worker. The full `App` (src/app/App.tsx), with the
// session, the queries, the live class and MSW in development, comes back here when the first
// area ships.
const rootElement = document.getElementById('root');

if (rootElement === null) {
  throw new Error('Missing #root element in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <V0App />
  </StrictMode>,
);
