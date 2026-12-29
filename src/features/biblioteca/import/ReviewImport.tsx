import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../../components/Button';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { PageHeader } from '../../../components/PageHeader';
import { TextField } from '../../../components/TextField';
import { Tile } from '../../../components/Tile';
import { mediaFailureMessage } from '../../media/api/mediaContract';
import { refreshLibrary } from '../api/libraryApi';
import type { TextDetails } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { createTextFailure } from '../editor/detailsForm';
import { readingTime, sourceLabels } from '../libraryText';
import { ChapterBlock } from '../reader/ChapterBlocks';
import { loadReaderFont } from '../reader/readerSettings';
import { type DraftBlock, type DraftChapter, type ImportedText, countText, imageOnlyPages } from './importModel';
import { cleanupLines, importServices, pageRuns } from './importText';
import { type ImportProgress, ImportSendError, blockShapes, sendImport } from './publishImport';
import { canMerge, mergeWithNext, renameChapter, splitChapter } from './reviewEdits';

function DraftImage({ block }: { readonly block: DraftBlock }) {
  const url = useMemo(() => (block.image === null ? null : URL.createObjectURL(block.image)), [block.image]);
  useEffect(
    () => () => {
      if (url !== null) {
        URL.revokeObjectURL(url);
      }
    },
    [url],
  );
  const name = block.text === '' ? 'Imagem do arquivo' : block.text;
  return (
    <figure className="my-6 flex flex-col gap-2">
      {url === null ? <span role="img" aria-label={name} className="block h-24 rounded-xl bg-current/8" /> : <img src={url} alt={name} className="max-h-96 w-full rounded-xl object-contain" />}
      {block.text !== '' && <figcaption className="font-sans text-[0.875em] opacity-80">{block.text}</figcaption>}
    </figure>
  );
}

/** The reader's default face (Literata), which the preview loads as the reader does. */
const readingFont = "'Literata Variable', Georgia, 'Times New Roman', serif";

/** A read block drawn as the reader will draw it. */
function DraftBlockView({ block, index }: { readonly block: DraftBlock; readonly index: number }) {
  if (block.kind === 'image') {
    return <DraftImage block={block} />;
  }
  return <ChapterBlock block={{ id: `draft-${String(index)}`, ...blockShapes[block.kind], text: block.text, image: null, emphasis: block.emphasis }} />;
}

function progressText(progress: ImportProgress): string {
  const chapters = `Enviando capítulo ${String(Math.min(progress.chapters + 1, progress.chapterTotal))} de ${String(progress.chapterTotal)}`;
  return progress.imageTotal === 0 ? `${chapters}…` : `${chapters} · imagem ${String(progress.images)} de ${String(progress.imageTotal)}…`;
}

type Sending = { readonly state: 'idle' } | { readonly state: 'sending'; readonly progress: ImportProgress | null } | { readonly state: 'failed'; readonly message: string; readonly textId: string | null };

/**
 * «Conferir» (the approved canvas's state): the chapters found, which the Professor renames,
 * merges or splits; «Como o aluno vai ler», the chapter as the reader will draw it; and «O que
 * entrou», with what the cleanup took out and the pages that were only an image. «Publicar na
 * Biblioteca» sends it all and publishes it; «Salvar rascunho» sends it and opens the editor.
 */
export function ReviewImport({ text, details, onBack }: { readonly text: ImportedText; readonly details: TextDetails; readonly onBack: () => void }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const headingId = useId();
  const previewId = useId();
  const reportId = useId();
  const [chapters, setChapters] = useState<readonly DraftChapter[]>(text.chapters);
  const [selected, setSelected] = useState(0);
  const [name, setName] = useState(text.chapters[0]?.title ?? '');
  const [splitting, setSplitting] = useState(false);
  const [sending, setSending] = useState<Sending>({ state: 'idle' });

  useEffect(() => {
    void loadReaderFont('literata');
  }, []);

  const chapter = chapters[selected];
  const counted = countText(chapters);
  const pages = chapters.flatMap(imageOnlyPages);
  const cleaned = cleanupLines(text);
  const busy = sending.state === 'sending';
  // Once a send stopped after creating the text, sending again would make a second one.
  const sent = busy || (sending.state === 'failed' && sending.textId !== null);

  const select = (index: number) => {
    setSelected(index);
    setName(chapters[index]?.title ?? '');
    setSplitting(false);
  };
  const commitName = () => {
    const renamed = renameChapter(chapters, selected, name);
    setChapters(renamed);
    setName(renamed[selected]?.title ?? '');
  };

  const send = (publish: boolean) => {
    setSending({ state: 'sending', progress: null });
    sendImport({ ...details, source: text.source }, renameChapter(chapters, selected, name), publish, importServices, (progress) => {
      setSending({ state: 'sending', progress });
    }).then(
      (textId) => {
        refreshLibrary(queryClient);
        void navigate(publish ? bibliotecaPaths.text(textId) : bibliotecaPaths.edit(textId));
      },
      (error: unknown) => {
        refreshLibrary(queryClient);
        if (error instanceof ImportSendError) {
          setSending({ state: 'failed', textId: error.textId, message: `O envio parou no meio: ${mediaFailureMessage(error.cause).replace(/\.$/, '')}. O texto ficou como rascunho, com o que já foi enviado.` });
          return;
        }
        const failure = createTextFailure(error);
        setSending({ state: 'failed', textId: null, message: failure === 'nickname' ? 'Defina seu apelido no Perfil antes de criar um texto.' : failure });
      },
    );
  };

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <title>{`Conferir ${details.title} · Biblioteca · OGLAB`}</title>
      <PageHeader title={details.title} subtitle={`Do ${sourceLabels[text.source]} · confira antes de publicar`} focusPath={`${bibliotecaPaths.send}#conferir`} />
      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-12">
        <Tile tone="deep-green" labelledBy={headingId} className="md:col-span-3 md:scroll-inside">
          <Button variant="secondary" onClick={onBack} unavailable={busy} className="self-start">
            ‹ Arquivo e dados
          </Button>
          <h2 id={headingId} className="text-card-title font-bold">
            Capítulos achados
          </h2>
          <p className="text-sm text-green-gray">Pelos títulos do arquivo. Renomeie, junte ou divida antes de publicar.</p>
          <ol className="flex flex-col gap-1">
            {chapters.map((entry, index) => (
              <li key={index}>
                <button
                  type="button"
                  aria-current={index === selected ? 'true' : undefined}
                  onClick={() => {
                    select(index);
                  }}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl bg-plant-black/20 px-2.5 text-left hover:bg-off-white/10 aria-[current=true]:bg-off-white/18 aria-[current=true]:font-bold"
                >
                  <span className="w-5 flex-none text-xs text-green-gray">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{entry.title}</span>
                  {imageOnlyPages(entry).length > 0 && (
                    <svg role="img" aria-label="tem páginas sem texto" viewBox="0 0 24 24" className="size-4 flex-none text-og-gold" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                      <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" />
                    </svg>
                  )}
                </button>
              </li>
            ))}
          </ol>
          {chapter !== undefined && (
            <div className="mt-auto flex flex-col gap-2 border-t border-off-white/14 pt-3">
              <form
                noValidate
                className="flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  commitName();
                }}
              >
                <TextField
                  label="Nome do capítulo"
                  name="chapterTitle"
                  autoComplete="off"
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                  onBlur={commitName}
                />
              </form>
              <Button
                variant="secondary"
                unavailable={busy || !canMerge(chapters, selected)}
                onClick={() => {
                  const merged = mergeWithNext(renameChapter(chapters, selected, name), selected);
                  setChapters(merged);
                }}
              >
                Juntar com o próximo
              </Button>
              <Button
                variant="secondary"
                aria-pressed={splitting}
                unavailable={busy || chapter.blocks.length < 2}
                onClick={() => {
                  setSplitting((on) => !on);
                }}
              >
                {splitting ? 'Cancelar divisão' : 'Dividir capítulo aqui'}
              </Button>
              {splitting && <p className="text-sm text-green-gray">Escolha, no texto ao lado, onde o novo capítulo começa.</p>}
            </div>
          )}
        </Tile>
        <Tile tone="dark" labelledBy={previewId} className="md:col-span-6 md:scroll-inside">
          <p className="text-xs font-bold tracking-wider text-green-gray uppercase">Como o aluno vai ler</p>
          {chapter !== undefined && (
            <div style={{ fontFamily: readingFont }} className="text-[1.0625rem] leading-relaxed">
              <h2 id={previewId} className="mb-3 text-2xl font-semibold">
                {chapter.title}
              </h2>
              {chapter.blocks.map((block, index) => (
                <div key={index}>
                  {splitting && index > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const split = splitChapter(renameChapter(chapters, selected, name), selected, index);
                        setChapters(split);
                        setSplitting(false);
                        setSelected(selected + 1);
                        setName(split[selected + 1]?.title ?? '');
                      }}
                      className="my-1 flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border-2 border-dashed border-og-gold/60 font-sans text-sm font-semibold text-og-gold hover:bg-og-gold/10"
                    >
                      Começar um capítulo aqui
                    </button>
                  )}
                  <DraftBlockView block={block} index={index} />
                </div>
              ))}
            </div>
          )}
          <p className="mt-2 font-sans text-sm text-green-gray">Depois de salvar, você corrige qualquer trecho no editor.</p>
        </Tile>
        <Tile tone="deep-green" labelledBy={reportId} className="md:col-span-3 md:scroll-inside">
          <h2 id={reportId} className="text-card-title font-bold">
            O que entrou
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            <li>
              {chapters.length.toLocaleString('pt-BR')} {chapters.length === 1 ? 'capítulo' : 'capítulos'}
            </li>
            <li>
              {counted.words.toLocaleString('pt-BR')} {counted.words === 1 ? 'palavra' : 'palavras'}
              {counted.images > 0 && ` e ${counted.images.toLocaleString('pt-BR')} ${counted.images === 1 ? 'imagem' : 'imagens'}`}
            </li>
            <li>cerca de {readingTime(counted.minutes)} de leitura</li>
          </ul>
          {cleaned.length > 0 && (
            <>
              <h3 className="mt-1 text-xs font-bold tracking-wider text-green-gray uppercase">Limpamos</h3>
              <ul className="flex flex-col gap-1 text-sm text-green-gray">
                {cleaned.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </>
          )}
          {pages.length > 0 && (
            <div role="note" className="flex flex-col gap-2 rounded-2xl bg-alert-surface p-3.5 text-sm leading-normal">
              <strong>{pageRuns(pages)}</strong>
              <span>São fotos das páginas: entram como imagem, mas o aluno não consegue marcar nem buscar esse trecho. Você pode digitá-lo no editor depois de salvar.</span>
            </div>
          )}
          <div className="mt-auto flex flex-col gap-2">
            <div aria-live="polite">{sending.state === 'sending' && <p role="status">{sending.progress === null ? 'Criando o texto…' : progressText(sending.progress)}</p>}</div>
            {sending.state === 'failed' && (
              <div role="alert" className={`flex flex-col gap-1 ${fieldErrorClasses()}`}>
                <p>{sending.message}</p>
                {sending.textId !== null && (
                  <Link to={bibliotecaPaths.edit(sending.textId)} className="underline">
                    Abrir o rascunho no editor
                  </Link>
                )}
                {sending.textId === null && sending.message.includes('Perfil') && (
                  <Link to="/perfil" className="underline">
                    Ir para o Perfil
                  </Link>
                )}
              </div>
            )}
            <Button
              unavailable={sent}
              onClick={() => {
                send(true);
              }}
            >
              Publicar na Biblioteca
            </Button>
            <Button
              variant="secondary"
              unavailable={sent}
              onClick={() => {
                send(false);
              }}
            >
              Salvar rascunho
            </Button>
          </div>
        </Tile>
      </div>
    </div>
  );
}
