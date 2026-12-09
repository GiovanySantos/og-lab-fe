import { afterEach, describe, expect, it, vi } from 'vitest';

import { turnstilePolicyName, turnstileScriptUrl } from '../../lib/turnstile';
import { loadTurnstile, readTurnstile, resetTurnstileLoader } from './turnstile';

const fakeApi = { render: () => 'widget-1', reset: () => undefined, remove: () => undefined };

function scripts(): HTMLScriptElement[] {
  return [...document.head.querySelectorAll('script')];
}

function onlyScript(): HTMLScriptElement {
  const [script, ...rest] = scripts();
  if (script === undefined || rest.length > 0) {
    throw new Error('Expected exactly one script');
  }
  return script;
}

/** A stand-in for the browser's `trustedTypes`, recording the policies created. */
function installTrustedTypes() {
  const policies: { name: string; createScriptURL: (input: string) => string }[] = [];

  Reflect.set(window, 'trustedTypes', {
    createPolicy(name: string, rules: { createScriptURL(input: string): string }) {
      if (policies.some((policy) => policy.name === name)) {
        throw new TypeError('A policy with this name exists');
      }
      policies.push({ name, createScriptURL: (input) => rules.createScriptURL(input) });
      return { createScriptURL: (input: string) => `trusted:${rules.createScriptURL(input)}` };
    },
  });
  return policies;
}

afterEach(() => {
  for (const script of scripts()) {
    script.remove();
  }
  Reflect.deleteProperty(window, 'turnstile');
  Reflect.deleteProperty(window, 'trustedTypes');
  resetTurnstileLoader();
  vi.useRealTimers();
});

describe('loadTurnstile', () => {
  it('resolves at once, adding no script, when Turnstile already runs', async () => {
    Reflect.set(window, 'turnstile', fakeApi);

    await expect(loadTurnstile()).resolves.toBe(fakeApi);
    expect(scripts()).toHaveLength(0);
  });

  it('adds Turnstile’s explicit-rendering script once, and resolves with its API when it loads', async () => {
    const first = loadTurnstile();
    const second = loadTurnstile();

    expect(second).toBe(first);
    const script = onlyScript();
    expect(script.src).toBe(turnstileScriptUrl);
    expect(script.async).toBe(true);

    Reflect.set(window, 'turnstile', fakeApi);
    script.dispatchEvent(new Event('load'));

    await expect(first).resolves.toBe(fakeApi);
    expect(readTurnstile()).toBe(fakeApi);
  });

  it('goes through the one Trusted Types policy, which refuses any other URL, and creates it once', async () => {
    const policies = installTrustedTypes();

    const load = loadTurnstile();
    onlyScript().dispatchEvent(new Event('error'));
    await expect(load).rejects.toThrow('Turnstile could not be loaded');

    const again = loadTurnstile();
    Reflect.set(window, 'turnstile', fakeApi);
    onlyScript().dispatchEvent(new Event('load'));
    await expect(again).resolves.toBe(fakeApi);

    expect(policies.map(({ name }) => name)).toEqual([turnstilePolicyName]);
    const [policy] = policies;
    expect(policy?.createScriptURL(turnstileScriptUrl)).toBe(turnstileScriptUrl);
    expect(() => policy?.createScriptURL('https://evil.example/x.js')).toThrow('Only the Turnstile script');
  });

  it('rejects, adding no script, where the page’s CSP allows no policy', async () => {
    Reflect.set(window, 'trustedTypes', {
      createPolicy() {
        throw new TypeError('Refused by the CSP');
      },
    });

    await expect(loadTurnstile()).rejects.toThrow('Refused by the CSP');
    expect(scripts()).toHaveLength(0);
  });

  it('rejects a policy factory that returns no policy', async () => {
    Reflect.set(window, 'trustedTypes', { createPolicy: () => ({}) });

    await expect(loadTurnstile()).rejects.toThrow('unexpected shape');
  });

  it('rejects, removing the script, when it fails to load, and loads afresh on the next call', async () => {
    const load = loadTurnstile();
    const failed = onlyScript();

    failed.dispatchEvent(new Event('error'));

    await expect(load).rejects.toThrow('Turnstile could not be loaded');
    expect(failed.isConnected).toBe(false);
    void loadTurnstile().catch(() => undefined);
    expect(onlyScript()).not.toBe(failed);
  });

  it('rejects when the script loads without the API', async () => {
    const load = loadTurnstile();

    onlyScript().dispatchEvent(new Event('load'));

    await expect(load).rejects.toThrow('without its API');
    expect(scripts()).toHaveLength(0);
  });

  it('rejects when nothing answers in time', async () => {
    vi.useFakeTimers();
    const load = loadTurnstile(1000);
    const assertion = expect(load).rejects.toThrow('did not load in time');

    await vi.advanceTimersByTimeAsync(1000);

    await assertion;
    expect(scripts()).toHaveLength(0);
  });
});
