import { useCallback, useEffect, useRef, useState } from 'react';

import type { Block } from '../api/libraryContract';

/** The device's speech synthesis, when the browser has one. */
function synthesis(): SpeechSynthesis | null {
  return typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
}

/**
 * What is read aloud of a block: its text, a list's items one by one; an image's caption, when
 * it has one; a PDF page's words sentence by sentence, its lines being only where the page broke.
 */
export function spokenParts(blocks: readonly Block[]): readonly string[] {
  return spokenBlockParts(blocks).map((part) => part.text);
}

/** The parts read aloud, each with the block it comes from, so the pages can follow the voice. */
export function spokenBlockParts(blocks: readonly Block[]): readonly { readonly text: string; readonly blockId: string }[] {
  return blocks.flatMap((block) =>
    (block.type === 'page' ? block.text.replace(/\s+/g, ' ').split(/(?<=[.!?…:])\s+/u) : block.text.split('\n'))
      .map((part) => part.trim())
      .filter((part) => part !== '')
      .map((text) => ({ text, blockId: block.id })),
  );
}

/** A Portuguese voice of the device, Brazil's first, or `null` to let the browser choose. */
export function portugueseVoice<T extends { readonly lang: string }>(voices: readonly T[]): T | null {
  return voices.find((voice) => voice.lang.toLowerCase() === 'pt-br') ?? voices.find((voice) => voice.lang.toLowerCase().startsWith('pt')) ?? null;
}

/**
 * «Ouvir o capítulo com a voz do aparelho» (library v1, reading 19): the chapter's blocks read
 * aloud by the browser's own speech synthesis, one after the other; nothing leaves the device.
 * Reading stops when the chapter changes or the reader leaves. `onBlock` hears each block as
 * its reading starts, so «Páginas» turns to it.
 */
export function useChapterVoice(blocks: readonly Block[], onBlock?: (blockId: string) => void) {
  const speech = synthesis();
  const [speaking, setSpeaking] = useState(false);
  const run = useRef(0);
  const onBlockRef = useRef(onBlock);

  useEffect(() => {
    onBlockRef.current = onBlock;
  });

  const stop = useCallback(() => {
    run.current += 1;
    synthesis()?.cancel();
    setSpeaking(false);
  }, []);

  const start = useCallback(() => {
    const engine = synthesis();
    if (engine === null) {
      return;
    }
    engine.cancel();
    const mine = ++run.current;
    const parts = spokenBlockParts(blocks);
    const voice = portugueseVoice(engine.getVoices());
    const say = (index: number) => {
      const part = parts[index];
      if (mine !== run.current) {
        return;
      }
      if (part === undefined) {
        setSpeaking(false);
        return;
      }
      onBlockRef.current?.(part.blockId);
      const utterance = new SpeechSynthesisUtterance(part.text);
      utterance.lang = 'pt-BR';
      utterance.voice = voice;
      utterance.onend = () => {
        say(index + 1);
      };
      utterance.onerror = () => {
        if (mine === run.current) {
          setSpeaking(false);
        }
      };
      engine.speak(utterance);
    };
    setSpeaking(true);
    say(0);
  }, [blocks]);

  useEffect(() => stop, [blocks, stop]);

  return { available: speech !== null, speaking, start, stop };
}
