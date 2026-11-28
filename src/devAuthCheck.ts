import { readDevAuthSource } from './features/auth/authConfig';

// `main.tsx` imports this before `./app/App`, whose module scope reads the auth configuration.
// A DEV configuration error would otherwise throw before anything renders and leave the page
// blank; here it shows as text and stops the app from evaluating. A build folds this away.
if (import.meta.env.DEV) {
  try {
    readDevAuthSource(import.meta.env);
  } catch (error) {
    const root = document.getElementById('root');

    if (root !== null) {
      root.textContent =
        error instanceof Error ? error.message : 'The development auth configuration is invalid.';
    }
    throw error;
  }
}
