import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { robotsMeta } from './crawlers';
import { auditCrawlers } from './distAudit';

// From the string, so Vitest's jsdom URL never reaches node:url.
const appDir = dirname(dirname(fileURLToPath(import.meta.url)));

function source(path: string): string {
  return readFileSync(join(appDir, path), 'utf8');
}

describe('no indexing and no AI crawlers (config/crawlers.ts)', () => {
  const html = source('index.html');
  const robots = source('public/robots.txt');

  it("puts the robots meta in index.html's head", () => {
    expect(html).toMatch(new RegExp(`<head>[\\s\\S]*${robotsMeta}[\\s\\S]*</head>`));
  });

  it('serves a robots.txt that disallows everything to every crawler, as the dist audit reads it', () => {
    const files = [
      { fileName: 'index.html', text: html },
      { fileName: 'robots.txt', text: robots },
    ];

    expect(auditCrawlers('dist', files)).toEqual([]);
  });

  it.each(['GPTBot', 'ClaudeBot', 'Google-Extended', 'CCBot', 'PerplexityBot', 'Bytespider', 'meta-externalagent'])(
    'names the AI crawler %s in robots.txt',
    (agent) => {
      expect(robots).toMatch(new RegExp(`^User-agent: ${agent}$`, 'm'));
    },
  );
});
