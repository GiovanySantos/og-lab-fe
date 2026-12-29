import { useQueryClient } from '@tanstack/react-query';
import { type ClipboardEvent, type DragEvent, useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { Tile } from '../../../components/Tile';
import { type MenuAction, MenuButton } from '../../../components/MenuButton';
import { getBlob } from '../../../lib/http';
import { isContractError } from '../../../lib/httpErrors';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { imageAccept, imagePath, mediaFailureMessage } from '../../media/api/mediaContract';
import { libraryApi, refreshLibrary } from '../api/libraryApi';
import { type Chapter, type LibraryText, type TextDetails, type TextSource, libraryErrors, libraryLimits } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { type DraftBlock, type FlowItem, type ImportedText, ImportRefusedError, type PdfVerdict, computerQuery, fileLimitOf, imageOnlyPages, importLimits } from '../import/importModel';
import { cleanupLines, importSummary, pageRuns, sendLibraryImage } from '../import/importText';
import { importAccept, readImportFile, titleOfName } from '../import/readFile';
import { readingTime } from '../libraryText';
import { createTextFailure } from '../editor/detailsForm';
import { pastedFlow } from './pasteFlow';
import { PdfChoiceDialog } from './PdfChoiceDialog';
import { PublishDialog } from './PublishDialog';
import { type BlockTag, type WriterChapter, blockElement, chapterElement, flowOfChapters, insertWords, readWriter, retag, sourceOfBlock, textElements, toggleStyle, topLevelOf } from './writerDom';
import { type SavedText, problemOf, saveOf, savedTextOf, signatureOf, syncText } from './writerSync';

/** How long after the last key the draft saves itself. */
export const autosaveDelayMs = 1500;

type Saving =
  | { readonly state: 'idle' }
  | { readonly state: 'dirty' }
  | { readonly state: 'saving' }
  | { readonly state: 'saved'; readonly at: Date }
  | { readonly state: 'failed'; readonly message: string; readonly stale: boolean };

interface Outline {
  readonly titles: readonly { readonly key: string; readonly title: string; readonly heading: Element | null }[];
  readonly words: number;
  readonly images: number;
}

const emptyOutline: Outline = { titles: [], words: 0, images: 0 };

function outlineOf(chapters: readonly WriterChapter[]): Outline {
  let words = 0;
  let images = 0;
  for (const chapter of chapters) {
    for (const block of chapter.blocks) {
      if (block.kind === 'image' || block.kind === 'page') {
        images += 1;
      }
      if (block.kind !== 'image') {
        words += block.text.split(/\s+/).filter((word) => word !== '').length;
      }
    }
  }
  return { titles: chapters.map((chapter, index) => ({ key: `${String(index)}:${chapter.title}`, title: chapter.title, heading: chapter.heading })), words, images };
}

function countLine(outline: Outline): string {
  const words = `${outline.words.toLocaleString('pt-BR')} ${outline.words === 1 ? 'palavra' : 'palavras'}`;
  const images = outline.images === 0 ? '' : ` · ${outline.images.toLocaleString('pt-BR')} ${outline.images === 1 ? 'imagem' : 'imagens'}`;
  return `${words}${images} · ${readingTime(Math.ceil(outline.words / 200))} de leitura`;
}

const details = (text: LibraryText, title: string): TextDetails => ({
  title,
  author: text.author,
  topic: text.topic,
  description: text.description,
  cover: text.cover,
  audience: text.audience,
});

/** The words a save failure shows, in pt-BR. */
function failureOf(error: unknown): { message: string; stale: boolean } {
  if (isContractError(error, 409, libraryErrors.stale)) {
    return { message: 'Este texto mudou em outra aba ou aparelho. Recarregue para continuar daqui.', stale: true };
  }
  if (isContractError(error, 409, libraryErrors.limitReached)) {
    return { message: 'O texto chegou a um limite da Biblioteca: 2 milhões de caracteres, 300 capítulos ou 300 imagens.', stale: false };
  }
  if (isContractError(error, 422, libraryErrors.imageUnusable)) {
    return { message: 'Uma imagem do texto não pode ser usada. Apague-a e insira de novo.', stale: false };
  }
  if (error instanceof Error && error.message.startsWith('No capítulo')) {
    return { message: error.message, stale: false };
  }
  return { message: 'Não foi possível salvar. Tentamos de novo quando você voltar a escrever.', stale: false };
}

interface WriterProps {
  /** The text and its chapters, or `null` for a new text. */
  readonly loaded: { readonly text: LibraryText; readonly chapters: readonly Chapter[] } | null;
}

/**
 * The page a Professor writes on: the text's title, then the whole text as one editable
 * document (`writerDom.ts`). A draft saves itself a moment after the last key; a published
 * text keeps its changes on the page until «Atualizar», so no reader meets half an edit (the
 * owner, 2026-12-29). The rest of the text's details waits for «Publicar».
 */
export function Writer({ loaded }: WriterProps) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const computer = useMediaQuery(computerQuery, false);
  const editorRef = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  const textRef = useRef<LibraryText | null>(loaded?.text ?? null);
  const savedRef = useRef<SavedText>({ chapters: new Map(), order: [] });
  const leadRef = useRef<string | null>(null);
  const sourceRef = useRef<TextSource>(loaded?.text.source ?? 'app');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const running = useRef<Promise<boolean> | null>(null);
  const again = useRef(false);
  const urls = useRef<string[]>([]);
  // The latest save, for the one that runs again after a save in progress.
  const saveRef = useRef<(publish: boolean) => Promise<boolean>>(() => Promise.resolve(false));
  const titleId = useId();
  const editorId = useId();
  const [title, setTitle] = useState(loaded?.text.title ?? '');
  const titleRef = useRef(title);
  const [text, setText] = useState<LibraryText | null>(loaded?.text ?? null);
  const [saving, setSaving] = useState<Saving>({ state: 'idle' });
  const [outline, setOutline] = useState<Outline>(emptyOutline);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  const [pdfChoice, setPdfChoice] = useState<{ readonly file: File; readonly imported: ImportedText; readonly verdict: PdfVerdict } | null>(null);
  const [dialog, setDialog] = useState<'publish' | 'details' | 'delete' | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const published = text?.status === 'published';

  const read = useCallback(() => (editorRef.current === null ? [] : readWriter(editorRef.current, titleRef.current, leadRef.current)), []);

  /** Draws the image of each `<figure>` that has none yet. */
  const showImages = useCallback(() => {
    for (const figure of Array.from(editorRef.current?.querySelectorAll('figure[data-image]') ?? [])) {
      const image = figure.querySelector('img');
      const id = figure instanceof HTMLElement ? (figure.dataset['image'] ?? '') : '';
      if (image === null || image.getAttribute('src') !== null || id === '') {
        continue;
      }
      image.setAttribute('src', '');
      getBlob(imagePath(id), new AbortController().signal).then(
        (blob) => {
          const url = URL.createObjectURL(blob);
          urls.current.push(url);
          image.src = url;
        },
        () => {
          image.alt = `${image.alt === '' ? 'Imagem' : image.alt}: não foi possível carregar`;
        },
      );
    }
  }, []);

  // The text as it was saved, drawn once; the page is the editor's from then on.
  useEffect(() => {
    const editor = editorRef.current;
    if (editor === null) {
      return undefined;
    }
    const sources = (loaded?.chapters ?? []).map((chapter) => ({ id: chapter.id, title: chapter.title, blocks: chapter.blocks.map(sourceOfBlock) }));
    const drawn = textElements(document, loaded?.text.title ?? '', sources);
    leadRef.current = drawn.leadId;
    editor.replaceChildren(...(drawn.nodes.length > 0 ? drawn.nodes : [document.createElement('p')]));
    const chapters = readWriter(editor, loaded?.text.title ?? '', drawn.leadId);
    const signatures = new Map<string, string>();
    for (const chapter of chapters) {
      const save = saveOf(chapter, 0);
      if (chapter.id !== null && typeof save !== 'string') {
        signatures.set(chapter.id, signatureOf(save));
      }
    }
    savedRef.current = savedTextOf(loaded?.chapters ?? [], signatures);
    setOutline(outlineOf(chapters));
    showImages();
    const kept = urls.current;
    return () => {
      kept.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [loaded, showImages]);

  /**
   * Saves the page: creates the text on its first words, then brings its chapters to what the
   * page holds. One save runs at a time; a change made meanwhile saves again after it.
   */
  const save = useCallback(
    (publish: boolean): Promise<boolean> => {
      clearTimeout(timer.current);
      if (running.current !== null) {
        again.current = true;
        return running.current;
      }
      const run = async (): Promise<boolean> => {
        const chapters = read();
        const problem = problemOf(chapters);
        if (problem !== null) {
          setSaving({ state: 'failed', message: problem, stale: false });
          return false;
        }
        const typedTitle = titleRef.current.trim();
        if (textRef.current === null && typedTitle === '' && chapters.length === 0) {
          setSaving({ state: 'idle' });
          return true;
        }
        setSaving({ state: 'saving' });
        try {
          let current = textRef.current;
          const title = (typedTitle || 'Sem título').slice(0, libraryLimits.textTitle);
          if (current === null) {
            current = await libraryApi.createText({ title, author: '', topic: '', description: '', cover: 'verde', audience: null, source: sourceRef.current });
            textRef.current = current;
            setText(current);
            void navigate(bibliotecaPaths.edit(current.id), { replace: true, state: { created: current.id } });
          } else if (current.title !== title) {
            current = await libraryApi.updateText(current.id, details(current, title));
            textRef.current = current;
            setText(current);
          }
          const textId = current.id;
          savedRef.current = await syncText(libraryApi, textId, chapters, savedRef.current, {
            publish,
            onChapterId: (chapter, id) => {
              if (chapter.heading instanceof HTMLElement) {
                chapter.heading.dataset['chapter'] = id;
              } else {
                leadRef.current = id;
              }
            },
          });
          refreshLibrary(queryClient);
          setSaving({ state: 'saved', at: new Date() });
          return true;
        } catch (error) {
          setSaving({ state: 'failed', ...failureOf(error) });
          return false;
        }
      };
      const started = run().then(async (done) => {
        running.current = null;
        if (again.current && done) {
          again.current = false;
          return saveRef.current(publish);
        }
        again.current = false;
        return done;
      });
      running.current = started;
      return started;
    },
    [navigate, queryClient, read],
  );
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  /** After any change: the outline follows, and a draft saves itself a moment later. */
  const changed = useCallback(() => {
    setOutline(outlineOf(read()));
    setSaving((now) => (now.state === 'failed' && now.stale ? now : { state: 'dirty' }));
    clearTimeout(timer.current);
    if (textRef.current?.status !== 'published') {
      timer.current = setTimeout(() => {
        void save(false);
      }, autosaveDelayMs);
    }
  }, [read, save]);

  useEffect(() => () => {
    clearTimeout(timer.current);
  }, []);

  // «Mais» closes on Escape or a press anywhere else; focus stays in the text meanwhile.
  useEffect(() => {
    if (!moreOpen) {
      return undefined;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
      }
    };
    const onPress = (event: PointerEvent) => {
      if (!(event.target instanceof Node && moreRef.current?.contains(event.target) === true)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPress);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPress);
    };
  }, [moreOpen]);

  // A page closed with changes not yet saved asks first.
  const unsaved = saving.state === 'dirty' || saving.state === 'saving' || (saving.state === 'failed' && !saving.stale);
  useEffect(() => {
    if (!unsaved) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [unsaved]);

  /** The top-level block the caret is in, or `null`. */
  const currentBlock = () => {
    const editor = editorRef.current;
    const selection = window.getSelection();
    return editor === null || selection === null || selection.rangeCount === 0 ? null : topLevelOf(editor, selection.anchorNode);
  };

  /** Puts elements after the block the caret is in (in place of it when it is empty), or at the end. */
  const insert = (nodes: readonly Element[]) => {
    const editor = editorRef.current;
    if (editor === null || nodes.length === 0) {
      return;
    }
    const at = currentBlock();
    if (at === null) {
      const only = editor.firstElementChild;
      if (editor.children.length === 1 && only !== null && only.localName === 'p' && only.textContent.trim() === '') {
        only.replaceWith(...nodes);
      } else {
        editor.append(...nodes);
      }
    } else if (at.textContent.trim() === '' && at.localName !== 'figure') {
      at.replaceWith(...nodes);
    } else {
      at.after(...nodes);
    }
    showImages();
    changed();
  };

  /** Sends a flow's images and draws it; `null` when every image failed is fine, they are left out. */
  const drawFlow = async (flow: readonly FlowItem[]): Promise<{ elements: Element[]; chapters: number; images: number; lost: number }> => {
    const pictures = flow.filter((item): item is DraftBlock => !('chapter' in item) && (item.kind === 'image' || item.kind === 'page') && item.image !== null);
    const sent = new Map<DraftBlock, { id: string; url: string } | null>();
    const what = pictures.every((picture) => picture.kind === 'page') ? 'página' : 'imagem';
    let done = 0;
    for (const picture of pictures) {
      setBusy(`Enviando ${what} ${String(done + 1)} de ${String(pictures.length)}…`);
      try {
        const image = picture.image;
        const uploaded = image === null ? null : await sendLibraryImage(image);
        if (uploaded !== null && image !== null) {
          const url = URL.createObjectURL(uploaded.reduced);
          urls.current.push(url);
          sent.set(picture, { id: uploaded.image.id, url });
        } else {
          sent.set(picture, null);
        }
      } catch (error) {
        setNotice(mediaFailureMessage(error));
        sent.set(picture, null);
      }
      done += 1;
    }
    setBusy(null);
    let chapters = 0;
    let images = 0;
    const elements = flow.flatMap((item): Element[] => {
      if ('chapter' in item) {
        chapters += 1;
        return [chapterElement(document, null, item.chapter)];
      }
      if (item.kind !== 'image' && item.kind !== 'page') {
        return [blockElement(document, { id: null, kind: item.kind, text: item.text, emphasis: item.emphasis, imageId: null })];
      }
      const image = sent.get(item);
      if (image === undefined || image === null) {
        return [];
      }
      images += 1;
      const figure = blockElement(document, { id: null, kind: item.kind, text: item.text, emphasis: [], imageId: image.id });
      figure.querySelector('img')?.setAttribute('src', image.url);
      return [figure];
    });
    return { elements, chapters, images, lost: pictures.length - images };
  };

  const imagesLine = (images: number, lost: number, missing: number) =>
    [
      images > 0 ? `${String(images)} ${images === 1 ? 'imagem entrou' : 'imagens entraram'}, sem os dados de local e de aparelho` : '',
      lost + missing > 0 ? `${String(lost + missing)} ${lost + missing === 1 ? 'imagem não veio' : 'imagens não vieram'}: insira com «Imagem»` : '',
    ]
      .filter((part) => part !== '')
      .join('; ');

  const paste = (data: DataTransfer) => {
    const pasted = pastedFlow(data.getData('text/html'), data.getData('text/plain'), Array.from(data.files));
    const [only] = pasted.flow;
    const selection = window.getSelection();
    if (pasted.flow.length === 1 && only !== undefined && !('chapter' in only) && only.kind === 'paragraph' && only.emphasis.length === 0 && selection !== null && selection.rangeCount > 0) {
      insertWords(selection.getRangeAt(0), only.text);
      changed();
      return;
    }
    if (pasted.flow.length === 0) {
      if (pasted.missingImages > 0) {
        setNotice(imagesLine(0, 0, pasted.missingImages));
      }
      return;
    }
    void drawFlow(pasted.flow).then(({ elements, chapters, images, lost }) => {
      insert(elements);
      const titles = chapters > 0 ? `${String(chapters)} ${chapters === 1 ? 'título virou capítulo' : 'títulos viraram capítulos'}` : '';
      const line = [titles, imagesLine(images, lost, pasted.missingImages)].filter((part) => part !== '').join('; ');
      setNotice(line === '' ? 'Colado.' : `Colado: ${line}.`);
    });
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    event.preventDefault();
    paste(event.clipboardData);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    paste(event.dataTransfer);
  };

  const format = (action: () => void) => {
    editorRef.current?.focus();
    action();
    changed();
  };

  const style = (tag: 'strong' | 'em') => {
    const selection = window.getSelection();
    const editor = editorRef.current;
    if (editor !== null && selection !== null && selection.rangeCount > 0 && toggleStyle(editor, selection.getRangeAt(0), tag)) {
      changed();
    }
  };

  const retagCurrent = (tag: BlockTag) => {
    format(() => {
      const at = currentBlock();
      if (at !== null) {
        const next = retag(at, tag);
        const range = document.createRange();
        range.selectNodeContents(next);
        range.collapse(false);
        window.getSelection()?.removeAllRanges();
        window.getSelection()?.addRange(range);
      }
    });
  };

  const addImage = async (file: File) => {
    const { elements, lost } = await drawFlow([{ kind: 'image', text: '', emphasis: [], image: file }]);
    if (lost > 0) {
      setNotice('Não conseguimos abrir esta imagem. Tente outra foto.');
    }
    insert(elements);
  };

  const openFile = async (file: File) => {
    setNotice(null);
    setBusy(`Lendo «${file.name}» no seu aparelho…`);
    let imported;
    try {
      imported = await readImportFile(file, fileLimitOf(computer), (page, pages) => {
        setBusy(`Lendo «${file.name}» no seu aparelho… Página ${String(page)} de ${String(pages)}.`);
      });
    } catch (error) {
      setBusy(null);
      setNotice(error instanceof ImportRefusedError ? error.message : 'Não foi possível ler este arquivo.');
      return;
    }
    if (imported.pdf !== undefined) {
      // A PDF the app does not recommend: the Professor chooses before anything enters.
      setBusy(null);
      setPdfChoice({ file, imported, verdict: imported.pdf });
      return;
    }
    await enterText(file, imported);
  };

  /** Takes a file's own title and kind, when the text has none yet. */
  const adoptFile = (imported: ImportedText) => {
    if (textRef.current === null) {
      sourceRef.current = imported.source;
    }
    if (titleRef.current.trim() === '') {
      titleRef.current = imported.title;
      setTitle(imported.title);
    }
  };

  /** A file's text, chapters and images, after the block the caret is in. */
  const enterText = async (file: File, imported: ImportedText) => {
    adoptFile(imported);
    const flow = flowOfChapters(imported.chapters, titleRef.current);
    const { elements, images, lost } = await drawFlow(flow);
    insert(elements);
    const pages = imported.chapters.flatMap(imageOnlyPages);
    const cleaned = cleanupLines(imported);
    setNotice(
      [
        `«${file.name}»: ${importSummary(imported)}.`,
        cleaned.length > 0 ? `Limpamos ${cleaned.join(', ')}.` : '',
        pages.length > 0 ? `${pageRuns(pages)} Essas páginas entram como imagem: o aluno não consegue marcar nem buscar esse trecho.` : '',
        lost > 0 ? imagesLine(images, lost, 0) : '',
      ]
        .filter((part) => part !== '')
        .join(' '),
    );
  };

  /**
   * A PDF as pages (owner, 2026-12-29): each drawn on this device and sent as an image, with the
   * words read from it kept for the search and the audio, unless it is scanned.
   */
  const enterPages = async (file: File, verdict: PdfVerdict) => {
    setPdfChoice(null);
    setNotice(null);
    if (outline.images + verdict.pages > importLimits.images) {
      setNotice(`Este texto ficaria com mais de ${String(importLimits.images)} imagens, o limite da Biblioteca. Divida o PDF e envie em partes.`);
      return;
    }
    setBusy(`Desenhando as páginas de «${file.name}»…`);
    let imported;
    try {
      imported = await (await import('../import/readPdfPages')).readPdfPages(file, titleOfName(file.name), verdict.kind === 'designed', (page, pages) => {
        setBusy(`Desenhando a página ${String(page)} de ${String(pages)}…`);
      });
    } catch (error) {
      setBusy(null);
      setNotice(error instanceof ImportRefusedError ? error.message : 'Não foi possível desenhar as páginas deste PDF.');
      return;
    }
    adoptFile(imported);
    const { elements, images, lost } = await drawFlow(flowOfChapters(imported.chapters, titleRef.current));
    insert(elements);
    const chapters = imported.chapters.length;
    setNotice(
      [
        `«${file.name}»: ${images.toLocaleString('pt-BR')} ${images === 1 ? 'página entrou' : 'páginas entraram'} como imagem, em ${chapters.toLocaleString('pt-BR')} ${chapters === 1 ? 'capítulo' : 'capítulos'}.`,
        verdict.kind === 'designed' ? 'O texto de cada página fica guardado para a busca e o áudio.' : '',
        lost > 0 ? `${String(lost)} ${lost === 1 ? 'página não veio' : 'páginas não vieram'}: tente abrir o arquivo de novo.` : '',
      ]
        .filter((part) => part !== '')
        .join(' '),
    );
  };

  const publishWith = async (form: TextDetails) => {
    setPending(true);
    setFailure(undefined);
    const done = await save(false);
    const current = textRef.current;
    if (!done || current === null) {
      setPending(false);
      setFailure('Não foi possível salvar o texto. Confira o aviso acima dele e tente de novo.');
      return;
    }
    try {
      const updated = await libraryApi.updateText(current.id, form);
      textRef.current = updated;
      if (dialog === 'publish') {
        savedRef.current = await syncText(libraryApi, current.id, read(), savedRef.current, { publish: true, onChapterId: () => undefined });
        await libraryApi.setTextStatus(current.id, 'published');
        refreshLibrary(queryClient);
        void navigate(bibliotecaPaths.text(current.id));
        return;
      }
      setText(updated);
      refreshLibrary(queryClient);
      setPending(false);
      setDialog(null);
    } catch (error) {
      setPending(false);
      setFailure(createTextFailure(error) === 'nickname' ? 'Defina seu apelido no Perfil antes de publicar.' : 'Não foi possível publicar. Tente de novo.');
    }
  };

  const update = async () => {
    const done = await save(true);
    if (done) {
      setNotice('Atualizado: os leitores já veem esta versão.');
    }
  };

  const setStatus = (status: 'draft') => {
    const current = textRef.current;
    if (current === null) {
      return;
    }
    libraryApi.setTextStatus(current.id, status).then(
      (saved) => {
        textRef.current = saved;
        setText(saved);
        refreshLibrary(queryClient);
        setNotice('O texto voltou a rascunho e saiu da estante.');
      },
      () => {
        setNotice('Não foi possível mudar o estado do texto. Tente de novo.');
      },
    );
  };

  const remove = () => {
    const current = textRef.current;
    if (current === null) {
      return;
    }
    setPending(true);
    libraryApi.deleteText(current.id).then(
      () => {
        refreshLibrary(queryClient);
        void navigate(bibliotecaPaths.mine);
      },
      () => {
        setPending(false);
        setFailure('Não foi possível excluir o texto. Tente de novo.');
      },
    );
  };

  const status =
    saving.state === 'saving'
      ? 'Salvando…'
      : saving.state === 'dirty'
        ? published
          ? 'Alterações ainda não enviadas aos leitores'
          : 'Alterações não salvas'
        : saving.state === 'saved'
          ? published
            ? 'Publicado · atualizado agora'
            : 'Rascunho · salvo agora · só você vê'
          : published
            ? 'Publicado'
            : text === null
              ? 'Rascunho novo · só você vê'
              : 'Rascunho · só você vê';
  const empty = outline.titles.length === 0 && title.trim() === '';
  const draftAction: MenuAction[] = published
    ? [
        {
          id: 'draft',
          label: 'Voltar a rascunho',
          variant: 'secondary',
          onSelect: () => {
            setStatus('draft');
          },
        },
      ]
    : [];
  const chapterCount = outline.titles.length;

  return (
    <div className="flex flex-col gap-3 md:h-full md:min-h-0 md:grid md:grid-cols-12 md:gap-2.5">
      <title>{`${title.trim() === '' ? 'Novo texto' : title} · Biblioteca · OGLAB`}</title>
      <Tile tone="deep-green" labelledBy={`${titleId}-caps`} className="hidden md:col-span-3 md:flex md:min-h-0 md:scroll-inside">
        <Link to={bibliotecaPaths.mine} className="flex min-h-10 items-center self-start rounded-full bg-off-white/12 px-4 text-sm font-semibold hover:bg-off-white/20">
          ‹ Meus textos
        </Link>
        <h2 id={`${titleId}-caps`} className="mt-2.5 ml-1.5 text-lg font-bold">
          Capítulos
        </h2>
        <p className="mb-2 ml-1.5 text-sm text-green-gray">Saem dos títulos de capítulo do texto. Para mudar a ordem, mova o trecho no texto.</p>
        <ChapterList outline={outline} />
        {chapterCount > 0 && <p className="mt-auto ml-1.5 pt-2 text-sm text-green-gray">{countLine(outline)}</p>}
      </Tile>
      <Tile tone="dark" label="Editor do texto" className="md:col-span-9 md:min-h-0">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link to={bibliotecaPaths.mine} aria-label="Voltar a Meus textos" className="flex size-11 items-center justify-center rounded-full bg-off-white/12 md:hidden">
            ‹
          </Link>
          <p role="status" className="min-w-0 flex-1 text-sm text-green-gray">
            {status}
          </p>
          <Button variant="secondary" onClick={() => {
              fileInput.current?.click();
            }} unavailable={busy !== null}>
            Abrir arquivo
          </Button>
          {text !== null && (
            <ButtonLink variant="secondary" to={bibliotecaPaths.read(text.id)} className="hidden md:inline-flex">
              Ver como aluno
            </ButtonLink>
          )}
          {published ? (
            <Button onClick={() => {
                void update();
              }} unavailable={saving.state === 'saving' || saving.state === 'idle' || saving.state === 'saved'}>
              Atualizar
            </Button>
          ) : (
            <Button
              onClick={() => {
                setFailure(undefined);
                setDialog('publish');
              }}
              unavailable={empty || busy !== null}
            >
              Publicar
            </Button>
          )}
          {text !== null && (
            <MenuButton
              label="Mais ações do texto"
              targetIds={editorId}
              items={[
                {
                  id: 'details',
                  label: 'Dados do texto',
                  variant: 'secondary',
                  onSelect: () => {
                    setFailure(undefined);
                    setDialog('details');
                  },
                },
                ...draftAction,
                {
                  id: 'delete',
                  label: 'Excluir texto',
                  variant: 'danger',
                  onSelect: () => {
                    setFailure(undefined);
                    setDialog('delete');
                  },
                },
              ]}
            />
          )}
        </div>
        {saving.state === 'failed' && (
          <p role="alert" className={fieldErrorClasses()}>
            {saving.message}{' '}
            {saving.stale && (
              <button type="button" className="cursor-pointer underline" onClick={() => {
                  window.location.reload();
                }}>
                Recarregar
              </button>
            )}
          </p>
        )}
        <div className="flex min-h-[60vh] flex-col overflow-hidden rounded-3xl bg-off-white text-plant-black md:min-h-0 md:flex-1">
          <div role="toolbar" aria-label="Formatação" aria-controls={editorId} className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-plant-black/12 bg-off-white px-3 py-1.5">
            <ToolButton
              label="Capítulo"
              onUse={() => {
                retagCurrent('h1');
              }}
            />
            <ToolButton
              label="Subtítulo"
              onUse={() => {
                retagCurrent('h2');
              }}
            />
            <span aria-hidden="true" className="mx-1 h-5.5 w-px bg-plant-black/18" />
            <ToolButton
              label="Negrito"
              short="B"
              className="font-extrabold"
              onUse={() => {
                style('strong');
              }}
            />
            <ToolButton
              label="Itálico"
              short="I"
              className="font-serif italic"
              onUse={() => {
                style('em');
              }}
            />
            <ToolButton
              label="Lista"
              onUse={() => {
                retagCurrent('ul');
              }}
            />
            <ToolButton
              label="Imagem"
              onUse={() => {
                imageInput.current?.click();
              }}
            />
            <span aria-hidden="true" className="mx-1 h-5.5 w-px bg-plant-black/18" />
            <div ref={moreRef} className="relative">
              <ToolButton
                label="Mais ▾"
                expanded={moreOpen}
                onUse={() => {
                  setMoreOpen((open) => !open);
                }}
              />
              {moreOpen && (
                <div role="group" aria-label="Mais formatos" className="absolute top-full left-0 z-20 mt-1 flex w-48 flex-col rounded-2xl bg-off-white p-1.5 shadow-lg ring-1 ring-plant-black/12">
                  {(
                    [
                      ['ol', 'Lista numerada'],
                      ['blockquote', 'Citação'],
                      ['aside', 'Nota do Professor'],
                    ] satisfies [BlockTag, string][]
                  ).map(([tag, name]) => (
                    <ToolButton
                      key={tag}
                      label={name}
                      className="justify-start"
                      onUse={() => {
                        setMoreOpen(false);
                        retagCurrent(tag);
                      }}
                    />
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="flex flex-col gap-4 px-5 py-6 md:min-h-0 md:flex-1 md:overflow-y-auto md:px-14">
            <label htmlFor={titleId} className="sr-only">
              Título do texto
            </label>
            <input
              id={titleId}
              value={title}
              maxLength={libraryLimits.textTitle}
              placeholder="Título do texto"
              autoComplete="off"
              onChange={(event) => {
                titleRef.current = event.target.value;
                setTitle(event.target.value);
                changed();
              }}
              className="w-full bg-transparent font-serif text-3xl font-semibold placeholder:text-plant-black/55 focus:outline-none"
            />
            <div
              id={editorId}
              ref={editorRef}
              role="textbox"
              aria-multiline="true"
              aria-label="Texto"
              aria-describedby={`${editorId}-hint`}
              contentEditable
              suppressContentEditableWarning
              onInput={changed}
              onPaste={onPaste}
              onDrop={onDrop}
              className="writer-text min-h-48 font-serif text-lg leading-relaxed focus:outline-none"
            />
            {chapterCount === 0 && (
              <div id={`${editorId}-hint`} className="flex flex-col gap-2.5 text-[15px] leading-normal text-plant-black/80">
                <p>
                  <strong>Escreva acima, ou cole</strong> o texto de um Word, do Google Docs ou de um site. Títulos, negrito, itálico e listas vêm junto; o resto da formatação fica para trás.
                </p>
                <p>
                  <strong>Capítulos:</strong> cada título de capítulo abre um novo. Sem nenhum, o texto é um capítulo só.
                </p>
                <p>
                  <strong>Tem o arquivo?</strong> Abra um PDF, EPUB, Word ou TXT em «Abrir arquivo» e ele aparece aqui para você conferir.
                </p>
                <section aria-labelledby={`${editorId}-pdf`} className="mt-2 grid gap-2.5 md:grid-cols-2">
                  <h3 id={`${editorId}-pdf`} className="font-bold text-plant-black md:col-span-2">
                    Qual PDF usar
                  </h3>
                  <p className="rounded-2xl bg-success-green/25 px-3.5 py-2.5 text-plant-black">
                    <strong>Recomendado</strong>
                    <br />
                    PDF feito de texto corrido, salvo do Word, Google Docs ou de um e-book. Os alunos podem buscar, marcar, ouvir e aumentar a letra.
                  </p>
                  <p className="rounded-2xl bg-og-gold/35 px-3.5 py-2.5 text-plant-black">
                    <strong>Não recomendado</strong>
                    <br />
                    PDF diagramado (Canva, InDesign, apresentação) ou escaneado. Ele entra como imagem de cada página, sem marcação nem letra maior; o escaneado também fica sem busca e sem áudio.
                  </p>
                </section>
              </div>
            )}
          </div>
        </div>
        <div aria-live="polite" className="flex flex-col gap-1.5">
          {busy !== null && <p role="status" className="text-sm text-green-gray">{busy}</p>}
          {notice !== null && <p className="rounded-2xl bg-success-green/18 px-3.5 py-2.5 text-sm">{notice}</p>}
        </div>
        <details className="rounded-2xl bg-tile-deep-green px-4 py-2.5 md:hidden">
          <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Capítulos ({chapterCount})</summary>
          <ChapterList outline={outline} />
        </details>
      </Tile>
      <input
        ref={fileInput}
        type="file"
        accept={importAccept}
        aria-label="Arquivo do texto"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file !== undefined) {
            void openFile(file);
          }
        }}
      />
      <input
        ref={imageInput}
        type="file"
        accept={imageAccept}
        aria-label="Imagem para o texto"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file !== undefined) {
            void addImage(file);
          }
        }}
      />
      {(dialog === 'publish' || dialog === 'details') && (
        <PublishDialog
          mode={dialog}
          text={text}
          title={title.trim() || 'Sem título'}
          summary={`${String(Math.max(chapterCount, 1))} ${chapterCount > 1 ? 'capítulos' : 'capítulo'} · ${countLine(outline)}`}
          pending={pending}
          error={failure}
          onSubmit={(form) => {
            void publishWith(form);
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {pdfChoice !== null && (
        <PdfChoiceDialog
          fileName={pdfChoice.file.name}
          verdict={pdfChoice.verdict}
          onPages={() => {
            void enterPages(pdfChoice.file, pdfChoice.verdict);
          }}
          onText={() => {
            setPdfChoice(null);
            void enterText(pdfChoice.file, pdfChoice.imported);
          }}
          onOtherFile={() => {
            setPdfChoice(null);
            fileInput.current?.click();
          }}
          onCancel={() => {
            setPdfChoice(null);
          }}
        />
      )}
      {dialog === 'delete' && (
        <ConfirmDialog
          title="Excluir este texto?"
          message="O texto, todos os capítulos e o ponto de leitura de cada pessoa são apagados para sempre. Para só tirar da estante, volte-o a rascunho."
          confirmLabel="Excluir"
          tone="danger"
          pendingLabel="Excluindo…"
          pending={pending}
          error={failure}
          onConfirm={remove}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}

function ChapterList({ outline }: { readonly outline: Outline }) {
  if (outline.titles.length === 0) {
    return <p className="rounded-2xl bg-plant-black/25 p-3.5 text-sm leading-normal text-green-gray">Ainda nenhum. Sem títulos, o texto todo vira um capítulo só.</p>;
  }
  return (
    <ol className="flex flex-col gap-1">
      {outline.titles.map((entry, index) => (
        <li key={entry.key}>
          <button
            type="button"
            onClick={() => {
              if (entry.heading instanceof HTMLElement) {
                entry.heading.scrollIntoView({ block: 'start' });
              }
            }}
            className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl bg-plant-black/20 px-2.5 text-left text-sm hover:bg-off-white/12"
          >
            <span className="w-5 flex-none text-xs text-green-gray">{index + 1}</span>
            <span className="min-w-0 flex-1 truncate">{entry.title}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

function ToolButton({
  label,
  short,
  className = '',
  expanded,
  onUse,
}: {
  readonly label: string;
  readonly short?: string;
  readonly className?: string;
  readonly expanded?: boolean;
  readonly onUse: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={short === undefined ? undefined : label}
      aria-expanded={expanded}
      // Keeps the caret where it is: the toolbar acts on the text the Professor is in.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onClick={onUse}
      className={`flex h-10 min-w-11 cursor-pointer items-center justify-center rounded-xl px-2.5 text-sm font-semibold hover:bg-plant-black/8 ${className}`}
    >
      {short ?? label}
    </button>
  );
}
