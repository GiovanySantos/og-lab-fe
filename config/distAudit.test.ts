import { describe, expect, it } from 'vitest';

import { robotsDirective } from './crawlers';
import { auditAppChunk, auditBuild, auditCrawlers, auditCss, auditHostingHeaders, auditHtml } from './distAudit';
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

  it('finds a _headers without the robots directive or without a CSP', () => {
    const text = '/*\n  X-Robots-Tag: noindex\n  X-Frame-Options: DENY\n';

    expect(auditHostingHeaders('dist', [{ fileName: '_headers', text }])).toEqual([
      `dist/_headers: no X-Robots-Tag with "${robotsDirective}"`,
      "dist/_headers: no Content-Security-Policy with frame-ancestors 'none'",
    ]);
  });
});
