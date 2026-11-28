import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const publishableKey = 'sb_publishable_0123456789abcdef';

function root(): HTMLElement {
  const element = document.getElementById('root');

  if (element === null) {
    throw new Error('The test page has no #root');
  }
  return element;
}

/** Evaluates the module afresh, the way `main.tsx` imports it, with the env stubbed first. */
async function importCheck(values: Readonly<Record<string, string>>): Promise<void> {
  for (const [name, value] of Object.entries(values)) {
    vi.stubEnv(name, value);
  }
  vi.resetModules();
  await import('./devAuthCheck');
}

beforeEach(() => {
  document.body.innerHTML = '<div id="root"><p>before</p></div>';
});

afterEach(() => {
  vi.unstubAllEnvs();
  document.body.innerHTML = '';
});

describe('devAuthCheck', () => {
  it('leaves the page alone when neither value is set', async () => {
    await importCheck({});

    expect(root().innerHTML).toBe('<p>before</p>');
  });

  it('leaves the page alone with a loopback URL and a key', async () => {
    await importCheck({
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey,
    });

    expect(root().innerHTML).toBe('<p>before</p>');
  });

  it('shows a refused URL as text in #root and rethrows, without the value', async () => {
    const url = 'http://192.168.0.10:54321';
    let thrown: unknown = null;

    try {
      await importCheck({ VITE_SUPABASE_URL: url, VITE_SUPABASE_PUBLISHABLE_KEY: publishableKey });
    } catch (error) {
      thrown = error;
    }

    expect(thrown).toBeInstanceOf(Error);
    const message = thrown instanceof Error ? thrown.message : '';
    expect(message).toContain('VITE_SUPABASE_URL');
    expect(root().textContent).toBe(message);
    expect(root().children).toHaveLength(0);
    expect(message).not.toContain(url);
  });

  it('shows the pairing error when only one value is set', async () => {
    await expect(importCheck({ VITE_SUPABASE_URL: 'http://127.0.0.1:54321' })).rejects.toThrow();

    expect(root().textContent).toBe(
      'Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, or neither.',
    );
  });
});
