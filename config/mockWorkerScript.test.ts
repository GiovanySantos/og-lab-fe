import { createContext, runInContext } from 'node:vm';

import { describe, expect, it, vi } from 'vitest';

import { mockWorkerPlugin, videoBypassScript } from './mockWorkerScript';

/** Runs the script as the worker's first lines and answers whether a request stays with the browser. */
function bypasses(path: string): boolean {
  const listeners: ((event: object) => void)[] = [];
  const stopImmediatePropagation = vi.fn();

  runInContext(
    videoBypassScript,
    createContext({
      URL,
      addEventListener: (_type: string, listener: (event: object) => void) => {
        listeners.push(listener);
      },
    }),
  );
  for (const listener of listeners) {
    listener({ request: { url: `http://127.0.0.1:5173${path}` }, stopImmediatePropagation });
  }
  return stopImmediatePropagation.mock.calls.length > 0;
}

describe('the mock Service Worker script', () => {
  it('leaves a lesson’s video to the browser, whose Range header the worker would lose', () => {
    expect(bypasses('/academy/lessons/1a000005-1111-4111-8111-000000000005/video')).toBe(true);
  });

  it.each([
    '/academy/lessons/1a000005-1111-4111-8111-000000000005/playback',
    '/academy/lessons/1a000005-1111-4111-8111-000000000005/video/x',
    '/academy/courses',
    '/app-config/captcha',
  ])('leaves %s to MSW', (path) => {
    expect(bypasses(path)).toBe(false);
  });

  it('is served before MSW’s own script, in development only', () => {
    const plugin = mockWorkerPlugin();

    expect(plugin.apply).toBe('serve');
    expect(plugin.name).toBe('oglab-mock-worker');
  });
});
