import type { QueryClient } from '@tanstack/react-query';
import type { DataRouter, Location } from 'react-router';
import { expect, vi } from 'vitest';

const consoleMethods = ['log', 'info', 'warn', 'error', 'debug', 'trace', 'dir', 'table'] as const;

// Every mock access token starts like the first, every mock refresh token like the second.
const tokenShapes = [/mock-access-\d+/, /mockRefresh\d+/];

/** Whether `value`, as JSON, holds a token-shaped string. */
export function holdsToken(value: unknown): boolean {
  const text = JSON.stringify(value);
  return tokenShapes.some((shape) => shape.test(text));
}

/** Spies on every place a token could leak to outside the client's memory. */
export function spyOnEveryLeak() {
  const setItem = vi.spyOn(Storage.prototype, 'setItem');
  const cookieSetter = vi.spyOn(Document.prototype, 'cookie', 'set');
  const consoleSpies = consoleMethods.map((method) => vi.spyOn(globalThis.console, method));

  return {
    /** The spies' findings, for a negative control that expects some. */
    findings(): string[] {
      const found: string[] = [];

      if (setItem.mock.calls.length > 0) {
        found.push('Storage.prototype.setItem');
      }
      if (cookieSetter.mock.calls.length > 0) {
        found.push('document.cookie');
      }
      if (consoleSpies.some((spy) => spy.mock.calls.length > 0)) {
        found.push('console');
      }
      if (localStorage.length > 0 || sessionStorage.length > 0) {
        found.push('web storage');
      }
      if (document.cookie !== '') {
        found.push('cookies');
      }
      return found;
    },
    expectNoneTripped() {
      expect(this.findings()).toEqual([]);
    },
  };
}

/**
 * Every location the router holds from now on. The memory router never writes
 * `window.history` or `window.location`, so its own state is what the app's URL and
 * history state really are.
 */
export function trackLocations(router: DataRouter): Location[] {
  const seen = [router.state.location];
  router.subscribe((state) => {
    seen.push(state.location);
  });
  return seen;
}

/** The places, other than the session client's memory, that hold a token-shaped string. */
export function findTokenLeaks(locations: readonly Location[], queryClient: QueryClient): string[] {
  const places: Readonly<Record<string, unknown>> = {
    'router locations': locations.map((location) => [
      location.pathname,
      location.search,
      location.hash,
      JSON.stringify(location.state),
    ]),
    'query cache': queryClient
      .getQueryCache()
      .getAll()
      .map((query) => ({ key: query.queryKey, state: query.state })),
    'mutation cache': queryClient
      .getMutationCache()
      .getAll()
      .map((mutation) => mutation.state),
  };

  return Object.entries(places)
    .filter(([, value]) => holdsToken(value))
    .map(([place]) => place);
}
