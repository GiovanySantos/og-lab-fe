import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Block } from '../api/libraryContract';
import { portugueseVoice, spokenParts, useChapterVoice } from './chapterVoice';

const block = (type: Block['type'], text: string): Block => ({ id: text, type, level: null, ordered: null, text, image: null, emphasis: [] });
const blocks = [block('heading', 'Raízes'), block('list', 'um\n dois \n'), block('image', '')];

class FakeUtterance {
  public lang = '';
  public voice: SpeechSynthesisVoice | null = null;
  public onend: (() => void) | null = null;
  public onerror: (() => void) | null = null;
  public constructor(public readonly text: string) {}
}

function fakeSpeech(voices: { lang: string }[] = [{ lang: 'pt-BR' }]) {
  const spoken: FakeUtterance[] = [];
  const engine = {
    speak: vi.fn((utterance: FakeUtterance) => {
      spoken.push(utterance);
    }),
    cancel: vi.fn(),
    getVoices: vi.fn(() => voices),
  };
  vi.stubGlobal('speechSynthesis', engine);
  vi.stubGlobal('SpeechSynthesisUtterance', FakeUtterance);
  return { engine, spoken };
}

describe('listening to the chapter (library v1, reading 19)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads every block\'s text, a list item by item, and skips what is empty', () => {
    expect(spokenParts(blocks)).toEqual(['Raízes', 'um', 'dois']);
    // A PDF page's lines are where the page broke: its words are read sentence by sentence.
    expect(spokenParts([block('page', 'MÓDULO 1\nAs raízes\ncrescem. No escuro!\n')])).toEqual(['MÓDULO 1 As raízes crescem.', 'No escuro!']);
  });

  it('picks Brazil\'s voice, another Portuguese one, or lets the browser choose', () => {
    const voice = (lang: string) => ({ lang });

    expect(portugueseVoice([voice('en-US'), voice('pt-PT'), voice('pt-BR')])?.lang).toBe('pt-BR');
    expect(portugueseVoice([voice('en-US'), voice('pt-PT')])?.lang).toBe('pt-PT');
    expect(portugueseVoice([voice('en-US')])).toBeNull();
  });

  it('speaks the parts one after the other in pt-BR, and stops when asked or when the chapter changes', () => {
    const { engine, spoken } = fakeSpeech();
    const { result, rerender } = renderHook(({ current }) => useChapterVoice(current), { initialProps: { current: blocks } });

    expect(result.current.available).toBe(true);
    act(() => {
      result.current.start();
    });
    expect(result.current.speaking).toBe(true);
    expect(spoken.map((each) => [each.text, each.lang])).toEqual([['Raízes', 'pt-BR']]);
    act(() => {
      spoken[0]?.onend?.();
    });
    act(() => {
      spoken[1]?.onend?.();
    });
    act(() => {
      spoken[2]?.onend?.();
    });
    expect(spoken.map((each) => each.text)).toEqual(['Raízes', 'um', 'dois']);
    expect(result.current.speaking).toBe(false);

    act(() => {
      result.current.start();
    });
    act(() => {
      result.current.stop();
    });
    expect(result.current.speaking).toBe(false);
    act(() => {
      spoken.at(-1)?.onend?.();
      spoken.at(-1)?.onerror?.();
    });
    expect(spoken).toHaveLength(4);

    act(() => {
      result.current.start();
    });
    act(() => {
      spoken.at(-1)?.onerror?.();
    });
    expect(result.current.speaking).toBe(false);

    act(() => {
      result.current.start();
    });
    rerender({ current: [block('paragraph', 'Outro')] });
    expect(result.current.speaking).toBe(false);
    expect(engine.cancel).toHaveBeenCalled();
  });

  it('offers nothing where the browser cannot speak', () => {
    const { result } = renderHook(() => useChapterVoice(blocks));

    expect(result.current.available).toBe(false);
    act(() => {
      result.current.start();
    });
    expect(result.current.speaking).toBe(false);
  });
});
