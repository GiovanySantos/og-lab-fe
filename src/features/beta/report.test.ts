import { describe, expect, it } from 'vitest';

import type { JournalEntry } from './journal';
import { buildReport, reportAsText, reportPage, reportSteps } from './report';

const entry = (time: number, text: string, bad = false): JournalEntry => ({ time, kind: 'tap', text, bad });

describe('a report', () => {
  it('counts each step from the first one kept, the newest 80, within a day', () => {
    const entries = Array.from({ length: 90 }, (_, index) => entry(1_000 + index * 10, String(index)));
    const steps = reportSteps(entries);
    expect(steps).toHaveLength(80);
    expect(steps[0]).toEqual({ at: 0, kind: 'tap', text: '10', bad: false });
    expect(steps.at(-1)?.at).toBe(790);
    expect(reportSteps([entry(0, 'a'), entry(200_000_000, 'b')]).at(-1)?.at).toBe(86_400_000);
    expect(reportSteps([])).toEqual([]);
  });

  it('keeps a path the contract takes, and falls back to the root', () => {
    expect(reportPage('/diarios/3f8e')).toBe('/diarios/3f8e');
    expect(reportPage('diarios')).toBe('/diarios');
    expect(reportPage('/a b')).toBe('/');
    expect(reportPage(`/${'a'.repeat(250)}`)).toBe('/');
  });

  it('is built trimmed and in NFC, and reads as plain text to copy', () => {
    const body = buildReport({
      clientId: 'c',
      kind: 'confusing',
      blocked: true,
      text: '  Ação  ',
      imageId: null,
      pathname: '/inicio',
      appVersion: 'abc',
      device: [{ label: 'Tela', value: '1 × 1' }],
      entries: [entry(5, 'Entrar', true)],
    });
    expect(body.text).toBe('Ação');
    const text = reportAsText(body);
    expect(text).toContain('Fiquei confuso · travou · /inicio · versão abc');
    expect(text).toContain('Tela: 1 × 1');
    expect(text).toContain('+0 s tap (falha): Entrar');
    expect(reportAsText({ ...body, blocked: false, kind: 'idea' })).toContain('Tenho uma ideia · deu para seguir');
    expect(reportAsText({ ...body, blocked: null, kind: 'broken' })).toContain('Algo quebrou · /inicio');
  });
});
