import { describe, expect, it } from 'vitest';

import { robotsDirective } from './crawlers';
import {
  auditAppChunk,
  auditBuild,
  auditCrawlers,
  auditCss,
  auditHostingHeaders,
  auditHtml,
  auditPublicChunks,
  auditRoomHeaders,
} from './distAudit';
import { roomHeadersFile } from '../room/config/roomHeaders.ts';
import { hostingHeadersFile } from './securityHeaders';

const cleanHtml = `<!doctype html><html><head><meta name="robots" content="${robotsDirective}" /><title>OGLAB</title>
<script type="module" crossorigin src="/assets/index-a1.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vendor-b2.js">
<link rel="stylesheet" crossorigin href="/assets/index-c3.css">
</head><body><div id="root"></div></body></html>`;

const robotsTxt = '# OGLAB\nUser-agent: *\nDisallow: /\n\nUser-agent: GPTBot\nDisallow: /\n';

describe('the dist audit (criterion 37)', () => {
  it('passes the HTML Vite writes', () => {
    expect(auditHtml('index.html', cleanHtml)).toEqual([]);
  });

  it.each([
    ['an inline script', '<script>alert(1)</script>', 'an inline script'],
    ['a module script with content', '<script type="module">import "/x.js"</script>', 'an inline script'],
    ['an inline style', '<style>body{}</style>', 'an inline <style>'],
    ['a style attribute', '<div style="color:red"></div>', 'a style attribute'],
    ['an event handler', '<img src="/a.png" onerror="x()">', 'an event-handler attribute'],
    ['a javascript: URL', '<a href="javascript:void(0)">x</a>', 'a javascript: URL'],
    ['a script from another origin', '<script src="https://cdn.example/x.js"></script>', 'a script from another origin'],
    ['a protocol-relative script', '<script src="//cdn.example/x.js"></script>', 'a script from another origin'],
    [
      'a stylesheet from another origin',
      '<link rel="stylesheet" href="https://cdn.example/x.css">',
      'a stylesheet or preload from another origin',
    ],
  ])('finds %s', (_case, html, problem) => {
    expect(auditHtml('index.html', html)).toEqual([`index.html: ${problem}`]);
  });

  it('finds a data: font in CSS, and passes a data: image', () => {
    expect(auditCss('a.css', '@font-face{src:url(data:font/woff2;base64,AAAA)}')).toEqual(['a.css: a data: font']);
    expect(auditCss('a.css', '@font-face{src:url("data:application/font-woff;base64,AAAA")}')).toEqual([
      'a.css: a data: font',
    ]);
    expect(auditCss('a.css', '.a{background:url(data:image/svg+xml;base64,AAAA)}')).toEqual([]);
  });

  it('finds eval( and new Function( in an app chunk, and not a method that ends in eval', () => {
    expect(auditAppChunk('a.js', 'const f=eval("1")')).toEqual(['a.js: eval(']);
    expect(auditAppChunk('a.js', 'const f=new Function("return 1")')).toEqual(['a.js: new Function(']);
    expect(auditAppChunk('a.js', 'x.retrieval(1);obj.eval(2)')).toEqual([]);
  });

  it('finds keys and JWT-shaped strings in any file, and skips the eval check for the room', () => {
    const files = [
      { fileName: 'assets/a.js', text: 'const k="sb_publishable_x";eval("1")' },
      { fileName: 'index.html', text: cleanHtml },
      { fileName: 'robots.txt', text: robotsTxt },
    ];

    expect(auditBuild('dist', files, true)).toEqual([
      'dist/assets/a.js: eval(',
      'dist/assets/a.js: a Supabase publishable key (sb_publishable_)',
    ]);
    expect(auditBuild('room/dist', files, false)).toEqual([
      'room/dist/assets/a.js: a Supabase publishable key (sb_publishable_)',
    ]);
  });
});

describe('the crawler audit (config/crawlers.ts)', () => {
  const page = { fileName: 'index.html', text: cleanHtml };
  const robots = { fileName: 'robots.txt', text: robotsTxt };

  it('passes pages with the robots meta and a robots.txt that disallows everything', () => {
    expect(auditCrawlers('dist', [page, robots])).toEqual([]);
  });

  it('finds a page without the robots meta, or with a weaker directive', () => {
    const bare = { fileName: 'left.html', text: '<html><head><title>x</title></head></html>' };
    const weak = { fileName: 'other.html', text: '<meta name="robots" content="noindex" />' };

    expect(auditCrawlers('room/dist', [page, bare, weak, robots])).toEqual([
      `room/dist/left.html: no <meta name="robots"> with "${robotsDirective}"`,
      `room/dist/other.html: no <meta name="robots"> with "${robotsDirective}"`,
    ]);
  });

  it('finds a missing robots.txt', () => {
    expect(auditCrawlers('dist', [page])).toEqual(['dist: no robots.txt']);
  });

  it.each([
    ['allows everything', 'User-agent: *\nDisallow:\n'],
    ['disallows only a path', 'User-agent: *\nDisallow: /gestao\n'],
    ['names one crawler only', 'User-agent: GPTBot\nDisallow: /\n'],
  ])('finds a robots.txt that %s', (_case, text) => {
    expect(auditCrawlers('dist', [page, { fileName: 'robots.txt', text }])).toEqual([
      'dist/robots.txt: does not disallow everything to every crawler',
    ]);
  });
});

describe('the hosting headers audit (dist/_headers)', () => {
  it('passes the file the build writes, with or without a room origin', () => {
    expect(auditHostingHeaders('dist', [{ fileName: '_headers', text: hostingHeadersFile(null) }])).toEqual([]);
    expect(
      auditHostingHeaders('dist', [{ fileName: '_headers', text: hostingHeadersFile('https://room.oglab.example') }]),
    ).toEqual([]);
  });

  it('finds a missing _headers', () => {
    expect(auditHostingHeaders('dist', [{ fileName: 'index.html', text: cleanHtml }])).toEqual(['dist: no _headers']);
  });

  it('finds a _headers without the robots directive, the isolation headers or a CSP', () => {
    const text = '/*\n  X-Robots-Tag: noindex\n  X-Frame-Options: DENY\n';

    expect(auditHostingHeaders('dist', [{ fileName: '_headers', text }])).toEqual([
      `dist/_headers: no X-Robots-Tag with "${robotsDirective}"`,
      'dist/_headers: no X-Content-Type-Options with "nosniff"',
      'dist/_headers: no Cross-Origin-Opener-Policy with "same-origin"',
      'dist/_headers: no Cross-Origin-Resource-Policy with "same-origin"',
      'dist/_headers: no Permissions-Policy',
      "dist/_headers: no Content-Security-Policy with frame-ancestors 'none'",
      'dist/_headers: no Content-Security-Policy that enforces Trusted Types',
      'dist/_headers: no Referrer-Policy with "no-referrer"',
      'dist/_headers: no Strict-Transport-Security with a year and includeSubDomains, without preload',
      'dist/_headers: no Cache-Control with "no-store" for /definir-senha',
      'dist/_headers: no Cache-Control with "no-store" for /definir-senha/*',
      'dist/_headers: no Content-Security-Policy of its own for /esqueci-senha',
      'dist/_headers: no Content-Security-Policy of its own for /esqueci-senha/*',
    ]);
  });

  it.each([
    ['Trusted Types', "; require-trusted-types-for 'script'; trusted-types 'none'", '', 'that enforces Trusted Types'],
    ['the camera off', 'camera=(), ', '', 'does not turn camera off'],
    ['DENY', 'X-Frame-Options: DENY', 'X-Frame-Options: SAMEORIGIN', 'no X-Frame-Options with "DENY"'],
    ['no referrer', 'Referrer-Policy: no-referrer', 'Referrer-Policy: origin', 'no Referrer-Policy with "no-referrer"'],
    ['no-store on /definir-senha', '/definir-senha\n  Cache-Control: no-store', '/definir-senha\n  Cache-Control: max-age=60', 'no Cache-Control with "no-store" for /definir-senha'],
    ['no-store on /definir-senha/', '/definir-senha/*\n  Cache-Control: no-store', '/definir-senha/*\n  Cache-Control: max-age=60', 'no Cache-Control with "no-store" for /definir-senha/*'],
    ['includeSubDomains', 'max-age=31536000; includeSubDomains\n', 'max-age=31536000\n', 'no Strict-Transport-Security with a year and includeSubDomains'],
    ['HSTS without preload', 'max-age=31536000; includeSubDomains\n', 'max-age=31536000; includeSubDomains; preload\n', 'no Strict-Transport-Security with a year and includeSubDomains, without preload'],
    ['the recovery page’s frame-ancestors', "frame-src https://challenges.cloudflare.com; frame-ancestors 'none'", 'frame-src https://challenges.cloudflare.com', "no frame-ancestors 'none' for /esqueci-senha"],
    ['the recovery page’s one policy', 'trusted-types oglab-turnstile', "trusted-types oglab-turnstile 'allow-duplicates'", 'no Trusted Types with only oglab-turnstile for /esqueci-senha'],
    ['the recovery page’s script-src', "script-src 'self' https://challenges.cloudflare.com", "script-src 'self' https://challenges.cloudflare.com https://cdn.example.com", 'a script-src or frame-src other than self and Turnstile for /esqueci-senha'],
    ['Turnstile kept out of connect-src', "connect-src 'self'; frame-src https://challenges", "connect-src 'self' https://challenges.cloudflare.com; frame-src https://challenges", "Turnstile's origin in connect-src for /esqueci-senha"],
  ])('finds an app _headers that loses %s', (_case, from, to, problem) => {
    const text = hostingHeadersFile(null).replace(from, to);

    expect(text).not.toBe(hostingHeadersFile(null));
    expect(auditHostingHeaders('dist', [{ fileName: '_headers', text }]).join('\n')).toContain(problem);
  });

  it('finds a camera, a microphone or a screen delegated to anything but the framed room', () => {
    const room = 'https://room.oglab.example';
    const audit = (text: string) => auditHostingHeaders('dist', [{ fileName: '_headers', text }]);
    const delegated = (origin: string) => hostingHeadersFile(null).replace('camera=()', `camera=(self "${origin}")`);

    // Nothing is framed, so nothing is delegated either.
    expect(audit(delegated(room))).toEqual(['dist/_headers: a Permissions-Policy that does not turn camera off']);
    expect(audit(hostingHeadersFile(room).replace(`microphone=(self "${room}")`, 'microphone=*'))).toEqual([
      'dist/_headers: a Permissions-Policy that does not turn microphone off',
    ]);
    expect(
      audit(hostingHeadersFile(room).replace(`display-capture=(self "${room}")`, 'display-capture=(self "https://evil.example")')),
    ).toEqual(['dist/_headers: a Permissions-Policy that does not turn display-capture off']);
    expect(audit(hostingHeadersFile(room).replace('geolocation=()', `geolocation=(self "${room}")`))).toEqual([
      'dist/_headers: a Permissions-Policy that does not turn geolocation off',
    ]);
  });

  it('finds a COEP, in the app or in the room', () => {
    const app = hostingHeadersFile(null).replace('/*\n', '/*\n  Cross-Origin-Embedder-Policy: require-corp\n');
    const room = roomHeadersFile('https://app.oglab.example').replace(
      '/*\n',
      '/*\n  Cross-Origin-Embedder-Policy: require-corp\n',
    );

    expect(auditHostingHeaders('dist', [{ fileName: '_headers', text: app }])).toEqual([
      'dist/_headers: a Cross-Origin-Embedder-Policy, which the room and Zoom do not opt in to',
    ]);
    expect(auditRoomHeaders('room/dist', [{ fileName: '_headers', text: room }])).toEqual([
      'room/dist/_headers: a Cross-Origin-Embedder-Policy, which the room and Zoom do not opt in to',
    ]);
  });
});

describe('the room headers audit (room/dist/_headers)', () => {
  const appOrigin = 'https://app.oglab.example';

  it('passes the file the room build writes', () => {
    expect(auditRoomHeaders('room/dist', [{ fileName: '_headers', text: roomHeadersFile(appOrigin) }])).toEqual([]);
    expect(
      auditRoomHeaders('room/dist', [{ fileName: '_headers', text: roomHeadersFile('http://127.0.0.1:5173') }]),
    ).toEqual([]);
  });

  it('finds a missing _headers', () => {
    expect(auditRoomHeaders('room/dist', [{ fileName: 'index.html', text: cleanHtml }])).toEqual([
      'room/dist: no _headers',
    ]);
  });

  it('finds an X-Frame-Options, which would stop the app framing the room', () => {
    const text = roomHeadersFile(appOrigin).replace('/*\n', '/*\n  X-Frame-Options: DENY\n');

    expect(auditRoomHeaders('room/dist', [{ fileName: '_headers', text }])).toEqual([
      'room/dist/_headers: an X-Frame-Options, which stops the app framing the room',
    ]);
  });

  it.each([
    ['none', "frame-ancestors 'none'"],
    ['a wildcard', 'frame-ancestors *'],
    ['two origins', `frame-ancestors ${appOrigin} https://other.example`],
    ['nothing', ''],
  ])('finds a frame-ancestors that names %s instead of the app origin', (_case, directive) => {
    const text = roomHeadersFile(appOrigin).replace(`frame-ancestors ${appOrigin}`, directive);

    expect(auditRoomHeaders('room/dist', [{ fileName: '_headers', text }])).toEqual([
      'room/dist/_headers: no Content-Security-Policy with frame-ancestors set to the app origin',
    ]);
  });

  it('finds a room _headers without the robots directive or the isolation headers', () => {
    const text = `/*\n  Content-Security-Policy: frame-ancestors ${appOrigin}\n`;

    expect(auditRoomHeaders('room/dist', [{ fileName: '_headers', text }])).toEqual([
      `room/dist/_headers: no X-Robots-Tag with "${robotsDirective}"`,
      'room/dist/_headers: no X-Content-Type-Options with "nosniff"',
      'room/dist/_headers: no Cross-Origin-Opener-Policy with "same-origin"',
      'room/dist/_headers: no Cross-Origin-Resource-Policy with "same-origin"',
      'room/dist/_headers: no Permissions-Policy',
    ]);
  });
});

describe('the public pages audit (src/main.tsx)', () => {
  const page = { fileName: 'assets/PublicDiariesPage-a.js', text: 'import{t}from"./shared-b.js";const n="Diário público, somente leitura.";' };
  const shared = { fileName: 'assets/shared-b.js', text: 'import("./lazy-c.js");export const t=1;' };
  const lazy = { fileName: 'assets/lazy-c.js', text: 'export const x=2;' };
  const member = { fileName: 'assets/App-d.js', text: 'headers:{Authorization:`Bearer ${t}`},"/session/refresh"' };

  it('passes public chunks that import nothing of the members’ area', () => {
    expect(auditPublicChunks('dist', [page, shared, lazy, member])).toEqual([]);
  });

  it('finds members’ code in any chunk the public pages import, statically or not', () => {
    const leaky = { ...lazy, text: 'const p="Pular para o conteúdo";' };
    expect(auditPublicChunks('dist', [page, shared, leaky, member])).toEqual([
      'dist/assets/lazy-c.js: the public pages load members\' code («Pular para o conteúdo»)',
    ]);
    const direct = { ...shared, text: 'import"./App-d.js";' };
    expect(auditPublicChunks('dist', [page, direct, member])).toEqual([
      'dist/assets/App-d.js: the public pages load members\' code («Bearer »)',
      'dist/assets/App-d.js: the public pages load members\' code («/session/refresh»)',
    ]);
  });

  it('finds a build without the public pages', () => {
    expect(auditPublicChunks('dist', [member])).toEqual(['dist: no chunk holds the public pages']);
  });
});
