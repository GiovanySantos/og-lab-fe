import { describe, expect, it } from 'vitest';

import { type DeviceWindow, appVersionOf, deviceFacts } from './device';

function standIn(navigator: object, options: { media?: string[]; navigation?: unknown[]; font?: string } = {}): DeviceWindow {
  return {
    navigator: { userAgent: '', onLine: true, maxTouchPoints: 5, language: 'pt-BR', hardwareConcurrency: 8, ...navigator },
    innerWidth: 390,
    innerHeight: 844,
    screen: { width: 390, height: 844 },
    devicePixelRatio: 3,
    document: { documentElement: { dataset: options.font === undefined ? {} : { font: options.font } } },
    performance: {
      getEntriesByType: () => options.navigation ?? [],
      now: () => 12_400,
    },
    matchMedia: (query) => ({ matches: (options.media ?? []).includes(query) }),
  };
}

function valueOf(facts: ReturnType<typeof deviceFacts>, label: string): string | undefined {
  return facts.find((fact) => fact.label === label)?.value;
}

describe('the device facts', () => {
  it('read the browser from its client hints, with the connection and the memory', () => {
    const facts = deviceFacts(
      standIn(
        {
          userAgentData: { brands: [{ brand: 'Not A;Brand', version: '99' }, { brand: 'Google Chrome', version: '131' }], platform: 'Android', mobile: true },
          connection: { effectiveType: '4g', rtt: 50, saveData: true },
          deviceMemory: 4,
        },
        { media: ['(pointer: coarse)', '(prefers-reduced-motion: reduce)', '(display-mode: standalone)'], font: 'dyslexic' },
      ),
    );
    expect(valueOf(facts, 'Navegador e sistema')).toBe('Google Chrome 131 · Android (celular)');
    expect(valueOf(facts, 'Tela')).toBe('390 × 844 de 390 × 844, densidade 3');
    expect(valueOf(facts, 'Toque')).toBe('sim (5 pontos)');
    expect(valueOf(facts, 'Conexão')).toBe('on-line · 4g, 50 ms · economia de dados');
    expect(valueOf(facts, 'Aparelho')).toBe('8 núcleos · 4 GB');
    expect(valueOf(facts, 'Preferências')).toBe('menos movimento · OpenDyslexic · instalado na tela inicial');
    expect(valueOf(facts, 'Carregamento')).toBe('aberta há 12 s');
  });

  it('fall back to the user agent, and to little when there is nothing', () => {
    const safari = deviceFacts(
      standIn({
        userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) Version/18.2 Mobile/15E148 Safari/604.1',
        onLine: false,
        userAgentData: { brands: [{ brand: 'Chromium', version: '1' }] },
        connection: { effectiveType: '3g' },
      }),
    );
    expect(valueOf(safari, 'Navegador e sistema')).toBe('Safari 18.2 · iPhone OS 18.2');
    expect(valueOf(safari, 'Conexão')).toBe('off-line · 3g');
    expect(valueOf(safari, 'Toque')).toBe('não');
    expect(valueOf(safari, 'Preferências')).toBe('Roboto · no navegador');

    const firefox = deviceFacts(standIn({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0' }));
    expect(valueOf(firefox, 'Navegador e sistema')).toBe('Firefox 133.0 · Windows NT 10.0');
    const unknown = deviceFacts(standIn({ userAgent: 'curl', userAgentData: { brands: [{ brand: 'X', version: 1 }], platform: 1 } }));
    expect(valueOf(unknown, 'Navegador e sistema')).toBe('Navegador · ?');
    const hinted = deviceFacts(standIn({ userAgentData: { brands: [{ brand: 'Edge', version: '131' }] } }));
    expect(valueOf(hinted, 'Navegador e sistema')).toBe('Edge 131 · ?');
    expect(valueOf(hinted, 'Aparelho')).toBe('8 núcleos');
  });

  it('say how long the page took to mount', () => {
    const window = standIn({});
    const facts = deviceFacts({
      ...window,
      performance: { getEntriesByType: () => [{ domContentLoadedEventEnd: 812.4 }], now: () => 0 },
    });
    expect(valueOf(facts, 'Carregamento')).toBe('812 ms até a página montar · aberta há 0 s');
  });

  it('name the build by its entry script’s hash', () => {
    const doc = document.implementation.createHTMLDocument();
    expect(appVersionOf(doc)).toBe('dev');
    doc.body.innerHTML = '<script type="module" src="/src/main.tsx"></script><script type="module" src="/assets/index-B3k9x2Qa.js"></script>';
    expect(appVersionOf(doc)).toBe('B3k9x2Qa');
  });
});
