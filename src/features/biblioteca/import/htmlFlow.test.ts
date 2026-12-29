import { describe, expect, it } from 'vitest';

import { headingLevels, htmlFlow, inlineText } from './htmlFlow';
import { parseMarkup } from './markupTree';

const picture = new Blob(['img']);
const images = (src: string) => (src === 'a.png' ? picture : null);

describe('htmlFlow', () => {
  it('reads a Google Docs copy: blocks inside a «b» of normal weight, and bold and italic set by style', () => {
    const root = parseMarkup('<b style="font-weight:normal" id="docs-internal-guid"><h1>Título</h1><p><span style="font-weight:700">forte</span> e <span style="font-style:italic">leve</span> e <span style="font-weight:400">comum</span></p></b>');
    const flow = htmlFlow(root, headingLevels(root), images);
    expect(flow).toEqual([
      { chapter: 'Título' },
      {
        kind: 'paragraph',
        text: 'forte e leve e comum',
        emphasis: [
          { start: 0, end: 5, style: 'bold' },
          { start: 8, end: 12, style: 'italic' },
        ],
        image: null,
      },
    ]);
  });

  it('lays out headings, paragraphs, quotes, lists, figures and tables', () => {
    const root = parseMarkup(`
      <h1>Capítulo</h1><h2></h2>
      <p>Um <b>negrito</b> e <em>itálico <strong>ambos</strong></em>.</p>
      texto solto <span>junto</span>
      <h2>Seção</h2><h3>Sub</h3><h4>Mais fundo</h4>
      <blockquote><p>Citação <i>curta</i></p></blockquote>
      <blockquote><p>Linha 1</p><p>Linha 2</p></blockquote><blockquote> </blockquote>
      <ul><li>um</li><li> </li><li>dois</li></ul><ol><li>primeiro</li></ol><ul></ul>
      <figure><img src="a.png"/><figcaption>Legenda</figcaption></figure>
      <figure><figcaption>Só legenda</figcaption></figure><figure></figure>
      <img src="falta.png"><img alt="sem src">
      <svg><image href="a.png"/></svg>
      <table><tr><td>A</td><td></td><td>B</td></tr><tr><td> </td></tr></table>
      <pre>  código
        aqui </pre><hr/>
      <section><div><p>Dentro</p></div></section>`);
    const flow = htmlFlow(root, headingLevels(root), images);
    expect(flow.map((item) => ('chapter' in item ? ['chapter', item.chapter] : [item.kind, item.text]))).toEqual([
      ['chapter', 'Capítulo'],
      ['paragraph', 'Um negrito e itálico ambos.'],
      ['paragraph', 'texto solto junto'],
      ['heading2', 'Seção'],
      ['heading3', 'Sub'],
      ['heading3', 'Mais fundo'],
      ['quote', 'Citação curta'],
      ['quote', 'Linha 1\nLinha 2'],
      ['list', 'um\ndois'],
      ['orderedList', 'primeiro'],
      ['image', 'Legenda'],
      ['paragraph', 'Só legenda'],
      ['image', ''],
      ['paragraph', 'A · B'],
      ['paragraph', 'código aqui'],
      ['paragraph', 'Dentro'],
    ]);
    const second = flow[1];
    expect(second !== undefined && 'emphasis' in second ? second.emphasis : null).toEqual([
      { start: 3, end: 10, style: 'bold' },
      { start: 13, end: 26, style: 'italic' },
      { start: 21, end: 26, style: 'bold' },
    ]);
    const quote = flow[6];
    expect(quote !== undefined && 'emphasis' in quote ? quote.emphasis : null).toEqual([{ start: 8, end: 13, style: 'italic' }]);
  });

  it('reads the levels the document uses, empty headings aside', () => {
    expect(headingLevels(parseMarkup('<h3>a</h3><h2> </h2><h5>b</h5>'))).toEqual([3, 5]);
  });
});

describe('inlineText', () => {
  it('folds whitespace, keeps line breaks as spaces, and joins touching spans', () => {
    const read = inlineText(parseMarkup('  <b>um </b><b> dois</b><br>três&shy;<i> </i>').children);
    expect(read).toEqual({ text: 'um dois três', emphasis: [{ start: 0, end: 7, style: 'bold' }] });
  });
});
