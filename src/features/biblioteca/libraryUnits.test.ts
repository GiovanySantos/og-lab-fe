import { describe, expect, it } from 'vitest';

import { readingFontStorageKey } from '../../lib/readingFont';
import { readDetailsForm } from './editor/detailsForm';
import { cleanText } from './import/importModel';
import { chapterCount, kindOf, readingTime, textMeta } from './libraryText';
import { defaultReaderSettings, loadReaderFont, readReaderSettings, readerSettingsStorageKey, saveReaderSettings } from './reader/readerSettings';

function memory(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));

  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      items.set(key, value);
    },
  };
}

const broken = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
};

describe('the reader settings', () => {
  it('reads what was saved, each unknown value replaced by its default', () => {
    const storage = memory();

    saveReaderSettings({ theme: 'papel', font: 'dyslexic', size: 4, spacing: 'justo', width: 'estreita', layout: 'paginas' }, storage);
    expect(readReaderSettings(storage)).toEqual({ theme: 'papel', font: 'dyslexic', size: 4, spacing: 'justo', width: 'estreita', layout: 'paginas' });
    expect(readReaderSettings(memory({ [readerSettingsStorageKey]: '{"layout":"livro"}' })).layout).toBe('rolando');
    expect(readReaderSettings(memory({ [readerSettingsStorageKey]: '{"theme":"neon","size":9}' }))).toEqual(defaultReaderSettings());
    expect(readReaderSettings(memory({ [readerSettingsStorageKey]: 'não é json' }))).toEqual(defaultReaderSettings());
    expect(readReaderSettings(broken)).toEqual(defaultReaderSettings());
    expect(() => {
      saveReaderSettings(defaultReaderSettings(), broken);
    }).not.toThrow();
  });

  it('follows OpenDyslexic from the account menu when nothing was chosen', () => {
    window.localStorage.setItem(readingFontStorageKey, 'dyslexic');
    expect(defaultReaderSettings().font).toBe('dyslexic');
    window.localStorage.removeItem(readingFontStorageKey);
    expect(defaultReaderSettings().font).toBe('roboto');
  });

  it('loads a font only when asked, once', async () => {
    await expect(loadReaderFont('roboto')).resolves.toBeUndefined();
    const literata = loadReaderFont('literata');

    expect(loadReaderFont('literata')).toBe(literata);
    await literata;
    await loadReaderFont('dyslexic');
  });
});

describe('the Biblioteca\'s words', () => {
  it('writes reading times and counts', () => {
    expect(readingTime(0)).toBe('1 min');
    expect(readingTime(52)).toBe('52 min');
    expect(readingTime(120)).toBe('2 h');
    expect(readingTime(160)).toBe('2 h 40');
    expect(readingTime(65)).toBe('1 h 05');
    expect(chapterCount(1)).toBe('1 capítulo');
    expect(textMeta({ source: 'md', chapterCount: 0, readingMinutes: 0 })).toBe('Markdown · 0 capítulos');
    expect(kindOf('heading', 3, null)).toBe('heading3');
    expect(kindOf('list', null, true)).toBe('orderedList');
  });
});

describe('the details form', () => {
  function form(values: Record<string, string>) {
    const data = new FormData();

    for (const [key, value] of Object.entries(values)) {
      data.set(key, value);
    }
    return data;
  }

  it('reads who may read, or keeps the rule when the choice is not in the form', () => {
    const kept = { levelAndPlan: null, roleIds: ['c51f7a93-2d4b-4c8e-9f1a-6b7c8d9e0f15'] };
    const role = (index: number) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
    const chosen = form({ title: 'Solo', audience: 'chosen', byLevel: 'on', minLevelId: 'grower', minPlanId: 'basic' });

    chosen.append('roleIds', role(301));
    chosen.append('roleIds', role(301));
    chosen.append('roleIds', 'mestre');
    expect(readDetailsForm(form({ title: 'Solo' }), kept)).toMatchObject({ details: { audience: kept } });
    expect(readDetailsForm(form({ title: 'Solo', audience: 'all' }), kept)).toMatchObject({ details: { audience: null } });
    expect(readDetailsForm(chosen, null)).toMatchObject({
      details: { audience: { levelAndPlan: { minLevelId: 'grower', minPlanId: 'basic' }, roleIds: [role(301)] } },
    });

    const many = form({ title: 'Solo', audience: 'chosen' });

    for (let index = 0; index < 51; index += 1) {
      many.append('roleIds', role(index));
    }
    expect(readDetailsForm(many, null)).toEqual({ errors: { audience: 'Escolha até 50 cargos.' } });
    expect(readDetailsForm(form({ title: '', audience: 'chosen', minLevelId: 'grower', minPlanId: 'basic' }), null)).toEqual({
      errors: { title: 'Dê um título ao texto.', audience: 'Escolha um nível e um plano, ou ao menos um cargo.' },
    });
  });

  it('reads the details, and refuses what is too long', () => {
    expect(readDetailsForm(form({ title: ' Solo ', cover: 'azul' }), null)).toEqual({
      details: { title: 'Solo', author: '', topic: '', description: '', cover: 'azul', audience: null },
    });
    expect(readDetailsForm(form({ title: 'x'.repeat(121), author: 'x'.repeat(121), topic: 'x'.repeat(41), description: 'x'.repeat(601) }), null)).toEqual({
      errors: { title: 'Até 120 caracteres.', author: 'Até 120 caracteres.', topic: 'Até 40 caracteres.', description: 'Até 600 caracteres.' },
    });
  });
});

describe('cleaning words', () => {
  it('cleans what was typed or read', () => {
    expect(cleanText('a\tb\r\nc\u200bd')).toBe('a b\ncd');
  });
});
