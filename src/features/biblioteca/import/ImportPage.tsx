import { useId, useRef, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '../../../components/Button';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { PageHeader } from '../../../components/PageHeader';
import { Tile } from '../../../components/Tile';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { type CoverColor, type TextDetails } from '../api/libraryContract';
import { AudienceFields } from '../editor/AudienceFields';
import { type DetailsErrors, readDetailsForm } from '../editor/detailsForm';
import { TextDetailsFields } from '../editor/TextDetailsFields';
import { useMediaQuery } from '../../../lib/useMediaQuery';
import { type ImportedText, ImportRefusedError, computerQuery, fileLimitOf, megabytes } from './importModel';
import { importSummary } from './importText';
import { importAccept, importFormats, readImportFile } from './readFile';
import { ReviewImport } from './ReviewImport';

type Reading = { readonly state: 'idle' } | { readonly state: 'reading'; readonly name: string; readonly page?: { readonly at: number; readonly of: number } } | { readonly state: 'read'; readonly name: string; readonly text: ImportedText } | { readonly state: 'refused'; readonly message: string };

/**
 * «Enviar texto para a Biblioteca» (the plan's phase 4, the approved canvas's «enviar»): the
 * Professor chooses a PDF, EPUB, DOCX, TXT or Markdown file, read here on their device, fills
 * in «Sobre o texto» and goes on to «Conferir». The file never leaves the device.
 */
export function ImportPage() {
  const formId = useId();
  const inputId = useId();
  const noteId = useId();
  const input = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [reading, setReading] = useState<Reading>({ state: 'idle' });
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [cover, setCover] = useState<CoverColor>('verde');
  const [title, setTitle] = useState('');
  const [fieldsKey, setFieldsKey] = useState(0);
  const [audienceKey, setAudienceKey] = useState(0);
  const [initial, setInitial] = useState<TextDetails | undefined>(undefined);
  const [missingFile, setMissingFile] = useState(false);
  const [reviewing, setReviewing] = useState<{ readonly text: ImportedText; readonly details: TextDetails } | null>(null);

  const fileLimit = fileLimitOf(useMediaQuery(computerQuery, false));

  const choose = (file: File | undefined) => {
    if (file === undefined) {
      return;
    }
    setMissingFile(false);
    setReading({ state: 'reading', name: file.name });
    readImportFile(file, fileLimit, (at, of) => {
      setReading((now) => (now.state === 'reading' && now.name === file.name ? { state: 'reading', name: file.name, page: { at, of } } : now));
    }).then(
      (text) => {
        setReading({ state: 'read', name: file.name, text });
        const form = formRef.current === null ? null : new FormData(formRef.current);
        const typed = (name: string) => {
          const value = form?.get(name);
          return typeof value === 'string' ? value : '';
        };
        if (typed('title').trim() === '') {
          // The file's own title and author fill the form, until the Professor types one.
          const author = typed('author').trim() === '' ? text.author : typed('author');
          setInitial({ title: text.title, author, topic: typed('topic'), description: typed('description'), cover, audience: null });
          setTitle(text.title);
          setFieldsKey((key) => key + 1);
        }
      },
      (error: unknown) => {
        setReading({
          state: 'refused',
          message: error instanceof ImportRefusedError ? error.message : 'Não conseguimos ler este arquivo no seu aparelho. Tente de novo ou envie em outro formato.',
        });
      },
    );
  };

  if (reviewing !== null) {
    return (
      <ReviewImport
        text={reviewing.text}
        details={reviewing.details}
        onBack={() => {
          setInitial(reviewing.details);
          setFieldsKey((key) => key + 1);
          setAudienceKey((key) => key + 1);
          setReviewing(null);
        }}
      />
    );
  }

  const submit = (form: FormData) => {
    const read = readDetailsForm(form, null);
    if ('errors' in read) {
      setErrors(read.errors);
    } else {
      setErrors({});
    }
    if (reading.state !== 'read') {
      setMissingFile(true);
      return;
    }
    if (!('errors' in read)) {
      setReviewing({ text: reading.text, details: read.details });
    }
  };

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <title>Enviar texto · Biblioteca · OGLAB</title>
      <PageHeader title="Enviar texto para a Biblioteca" subtitle="O arquivo é lido no seu aparelho e não é enviado." back={{ to: bibliotecaPaths.mine, label: 'Voltar à Biblioteca' }} />
      <div className="grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-12">
        <Tile tone="deep-green" label="Arquivo" className="md:col-span-7 md:scroll-inside">
          <div id={noteId} role="note" className="flex gap-4 rounded-3xl bg-tile-gold p-4 text-tile-dark">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-0.5 size-7 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 5h16M4 10h16M4 15h10M4 20h7" />
            </svg>
            <div>
              <p className="mb-1 text-lg font-bold">A Biblioteca aceita só arquivos de texto.</p>
              <p className="leading-normal">
                Guardamos as palavras e as imagens que estão no meio do texto. Limpamos páginas em branco, cabeçalhos, rodapés e números de página. Arquivo sem texto, como um PDF que é só
                foto das páginas, não é aceito. Áudio e vídeo não entram.
              </p>
            </div>
          </div>
          <div
            data-dragging={dragging || undefined}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => {
              setDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              choose(event.dataTransfer.files[0]);
            }}
            className="flex min-h-56 flex-1 flex-col items-center justify-center gap-3.5 rounded-3xl bg-plant-black/25 p-5 text-center ring-2 ring-off-white/35 ring-inset data-dragging:bg-plant-black/40 data-dragging:ring-success-green"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-11 text-success-green" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />
            </svg>
            <p className="text-lg font-semibold">Arraste o arquivo para cá</p>
            <input
              ref={input}
              id={inputId}
              type="file"
              accept={importAccept}
              aria-label="Arquivo do texto"
              className="sr-only"
              onChange={(event) => {
                choose(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            <Button
              onClick={() => {
                input.current?.click();
              }}
            >
              {reading.state === 'read' ? 'Trocar arquivo' : 'Escolher arquivo'}
            </Button>
            <ul aria-label="Formatos aceitos" className="flex flex-wrap justify-center gap-1.5">
              {importFormats.map((format) => (
                <li key={format.extension} className="rounded-lg bg-off-white/12 px-2.5 py-1 text-sm font-bold">
                  {format.label}
                </li>
              ))}
            </ul>
            <p className="text-sm text-green-gray">Um arquivo por vez, até {megabytes(fileLimit)}.</p>
            <div aria-live="polite" className="min-h-6">
              {reading.state === 'reading' && (
                <p role="status">
                  Lendo «{reading.name}» no seu aparelho…{reading.page === undefined ? '' : ` Página ${String(reading.page.at)} de ${String(reading.page.of)}.`}
                </p>
              )}
              {reading.state === 'read' && (
                <p role="status">
                  <strong>«{reading.name}»</strong>: {importSummary(reading.text)}.
                </p>
              )}
            </div>
            {reading.state === 'refused' && (
              <p role="alert" className={fieldErrorClasses()}>
                {reading.message}
              </p>
            )}
            {missingFile && reading.state !== 'refused' && (
              <p role="alert" className={fieldErrorClasses()}>
                Escolha um arquivo para enviar.
              </p>
            )}
          </div>
          <Link to={bibliotecaPaths.newText} className="flex min-h-11 items-center gap-3 rounded-2xl bg-off-white/8 px-4 py-3.5 hover:bg-off-white/14">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5.5 flex-none text-og-gold" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
            </svg>
            <span className="flex-1">
              <strong>Prefere escrever aqui?</strong> <span className="text-green-gray">Crie o texto direto no app, capítulo por capítulo.</span>
            </span>
            <span aria-hidden="true" className="font-semibold text-success-green">
              Escrever ›
            </span>
          </Link>
        </Tile>
        <Tile tone="green" labelledBy={`${formId}-title`} className="md:col-span-5 md:scroll-inside">
          <h2 id={`${formId}-title`} className="text-card-title font-bold">
            Sobre o texto
          </h2>
          <form
            ref={formRef}
            id={formId}
            noValidate
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              submit(new FormData(event.currentTarget));
            }}
          >
            <TextDetailsFields key={`details-${String(fieldsKey)}`} initial={initial} errors={errors} cover={cover} onCover={setCover} previewTitle={title} onTitle={setTitle} />
            <AudienceFields key={`audience-${String(audienceKey)}`} initial={initial?.audience ?? null} error={errors.audience} />
            <p className="text-sm text-green-gray">Quem pode ler é você quem escolhe: todos os membros, alguns níveis ou planos, ou só quem tem certos cargos.</p>
            <div className="flex flex-wrap justify-end gap-2.5">
              <Button type="submit" unavailable={reading.state === 'reading'}>
                Enviar e conferir
              </Button>
            </div>
          </form>
        </Tile>
      </div>
    </div>
  );
}
