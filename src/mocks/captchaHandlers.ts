import { HttpResponse, http } from 'msw';

import { captchaConfigPath } from '../lib/turnstile';

/**
 * Cloudflare's documented Turnstile test site keys, which work on any host, `127.0.0.1`
 * included, and never on a real form: only the mocks and the tests use them.
 */
export const turnstileTestSiteKeys = {
  /** Always passes, with a visible widget. */
  pass: '1x00000000000000000000AA',
  /** Always blocks, with a visible widget: the widget's own error. */
  block: '2x00000000000000000000AB',
  /** Always asks the person to interact. */
  interactive: '3x00000000000000000000FF',
} as const;

/**
 * The site key the hosting Worker would serve (`GET /app-config/captcha`): `pass`, `block` and
 * `interactive` pick a test key; `missing` answers the Worker's 503 for an environment with no
 * key, which the page shows as a check that could not load.
 */
export type CaptchaScenario = keyof typeof turnstileTestSiteKeys | 'missing';

const captchaScenarios: readonly CaptchaScenario[] = ['pass', 'block', 'interactive', 'missing'];

export function readCaptchaScenario(value: string | null): CaptchaScenario {
  return captchaScenarios.find((scenario) => scenario === value) ?? 'pass';
}

export function captchaHandlers(captcha: CaptchaScenario = 'pass') {
  return [
    http.get(captchaConfigPath, () =>
      captcha === 'missing'
        ? new HttpResponse(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
        : HttpResponse.json({ siteKey: turnstileTestSiteKeys[captcha] }, { headers: { 'Cache-Control': 'no-store' } }),
    ),
  ];
}
