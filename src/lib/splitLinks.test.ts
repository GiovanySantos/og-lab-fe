import { describe, expect, it } from 'vitest';

import { splitLinks } from './splitLinks';

describe('splitLinks (home v1, readings chosen 5)', () => {
  it('turns http and https URLs into links, leaving the sentence’s punctuation out', () => {
    expect(splitLinks('Veja https://oglab.app.br/academia. E http://exemplo.com/a?b=1, também')).toEqual([
      { kind: 'text', text: 'Veja ' },
      { kind: 'link', href: 'https://oglab.app.br/academia' },
      { kind: 'text', text: '. E ' },
      { kind: 'link', href: 'http://exemplo.com/a?b=1' },
      { kind: 'text', text: ', também' },
    ]);
  });

  it('leaves every other scheme, a bare www. and HTML as text', () => {
    const text = 'javascript:alert(1) data:text/html,x mailto:a@b.c www.oglab.app.br <a href="https://x.y">';
    expect(splitLinks(text).filter((part) => part.kind === 'link')).toEqual([{ kind: 'link', href: 'https://x.y' }]);
    expect(splitLinks('https://')).toEqual([{ kind: 'text', text: 'https://' }]);
    expect(splitLinks('')).toEqual([]);
  });
});
