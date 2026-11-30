import { afterEach, describe, expect, it } from 'vitest';

import { inertOutside } from './inertOutside';

afterEach(() => {
  document.body.replaceChildren();
});

describe('inertOutside', () => {
  it('makes every sibling along the way to <body> inert and gives back exactly what it took', () => {
    document.body.innerHTML = `
      <a id="skip" href="#conteudo">Pular</a>
      <div id="page">
        <header id="bar"></header>
        <main>
          <section id="panel"></section>
          <div id="layer"><p id="band"></p><div id="host"></div></div>
          <aside id="already" inert></aside>
        </main>
      </div>`;
    const layer = document.getElementById('layer');

    if (layer === null) {
      throw new Error('no layer');
    }

    const release = inertOutside(layer);
    const inert = (id: string) => document.getElementById(id)?.hasAttribute('inert');

    expect(['skip', 'bar', 'panel', 'already'].map(inert)).toEqual([true, true, true, true]);
    expect(['page', 'layer', 'band', 'host'].map(inert)).toEqual([false, false, false, false]);

    release();

    expect(['skip', 'bar', 'panel'].map(inert)).toEqual([false, false, false]);
    expect(inert('already')).toBe(true);
  });
});
