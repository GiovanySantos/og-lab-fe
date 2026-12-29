import { type ReactNode, useId, useState } from 'react';
import { Link } from 'react-router';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { PageHeader } from '../../../components/PageHeader';
import { Tile, TilePlaceholder } from '../../../components/Tile';
import { isContractError } from '../../../lib/httpErrors';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { RetryButton } from '../../parceiros/partnerParts';
import { useNotebook, useReviews } from '../api/libraryApi';
import { libraryErrors, type MarkColor, markColors, type NotebookMark } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { markColorClasses, markColorNames } from '../marks/markModel';
import { notebookMarkdown, notebookPdf, saveFile } from './notebookExport';
import { filterNotebook, groupNotebook, type NotebookFilter, noFilter } from './notebookFilter';

const exportDate = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'long' }).format(new Date());

const filterClasses = (on: boolean) =>
  `flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-2xl px-3 text-left text-sm ${on ? 'bg-off-white/18 font-semibold' : 'hover:bg-off-white/10'}`;

/**
 * «Meu caderno» (the canvas «Caderno», approved on 2026-12-28): every mark, note and pinned topic
 * of the reader, by text and chapter, with filters by text, colour and topic and a search in
 * the reader's own words. Only the reader sees it (library v1, reading 14).
 */
export function NotebookPage() {
  const notebook = useNotebook();
  const reviews = useReviews();
  const [filter, setFilter] = useState<NotebookFilter>(noFilter);
  const filtersId = useId();
  const marksId = useId();

  const header = (
    <>
      <title>Meu caderno · Biblioteca · OGLAB</title>
      <PageHeader title="Meu caderno" subtitle="Tudo o que você marcou, anotou e fixou. Só você vê." back={{ to: bibliotecaPaths.home, label: 'Voltar à Biblioteca' }} />
    </>
  );

  if (notebook.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <div role="status">
          <span className="sr-only">Carregando o caderno…</span>
          <TilePlaceholder className="h-72" />
        </div>
      </div>
    );
  }
  if (notebook.isError) {
    const refused = isContractError(notebook.error, 403, libraryErrors.forbidden);

    return (
      <div className="flex flex-col gap-4">
        {header}
        <Tile tone="dark" label="Meu caderno">
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title={refused ? 'Seu acesso ainda não inclui marcar e anotar na Biblioteca.' : 'Não foi possível carregar o caderno.'}
            hint={refused ? 'Quando ele incluir, suas marcações aparecem aqui.' : 'Tente de novo em alguns segundos.'}
          >
            {!refused && (
              <RetryButton
                onRetry={() => {
                  void notebook.refetch();
                }}
              />
            )}
          </BodyState>
        </Tile>
      </div>
    );
  }

  const marks = notebook.data;
  const texts = groupNotebook(marks);
  const filtered = filterNotebook(marks, filter);
  const shown = groupNotebook(filtered);
  const due = reviews.data?.due.length;
  const count = (test: (mark: NotebookMark) => boolean) => String(marks.filter(test).length);
  const pinned = marks.filter((mark) => mark.topic !== null);
  const change = (next: Partial<NotebookFilter>) => {
    setFilter((current) => ({ ...current, ...next }));
  };

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      {header}
      {marks.length === 0 ? (
        <Tile tone="dark" label="Meu caderno">
          <BodyState
            icon={<DiaryIcon name="leaf" />}
            title="Seu caderno está vazio."
            hint="Abra um texto da Biblioteca e selecione um trecho para marcar, anotar ou fixar como tópico."
          />
        </Tile>
      ) : (
        <div className="grid gap-2.5 md:min-h-0 md:flex-1 md:grid-cols-12">
          <Tile tone="deep-green" labelledBy={filtersId} className="md:col-span-4 md:scroll-inside lg:col-span-3">
            <h2 id={filtersId} className="sr-only">
              Filtros
            </h2>
            <FilterGroup label="Textos">
              {texts.map((text) => (
                <FilterButton
                  key={text.textId}
                  on={filter.textId === text.textId}
                  count={count((mark) => mark.textId === text.textId)}
                  onClick={() => {
                    change({ textId: filter.textId === text.textId ? null : text.textId });
                  }}
                >
                  {text.textTitle}
                </FilterButton>
              ))}
            </FilterGroup>
            <FilterGroup label="Cores">
              {markColors.map((color: MarkColor) => (
                <FilterButton
                  key={color}
                  on={filter.color === color}
                  count={count((mark) => mark.color === color)}
                  dot={markColorClasses[color].dot}
                  onClick={() => {
                    change({ color: filter.color === color ? null : color });
                  }}
                >
                  {markColorNames[color]}
                </FilterButton>
              ))}
            </FilterGroup>
            {pinned.length > 0 && (
              <FilterGroup label="Tópicos fixados">
                <FilterButton
                  on={filter.pinnedOnly}
                  count={String(pinned.length)}
                  onClick={() => {
                    change({ pinnedOnly: !filter.pinnedOnly });
                  }}
                >
                  Só os tópicos fixados
                </FilterButton>
              </FilterGroup>
            )}
          </Tile>
          <Tile tone="dark" labelledBy={marksId} className="md:col-span-8 md:scroll-inside lg:col-span-9">
            <h2 id={marksId} className="sr-only">
              Marcações
            </h2>
            <div className="flex flex-wrap items-center gap-2.5">
              {due !== undefined && (
                <ButtonLink to={bibliotecaPaths.review}>{due === 0 ? 'Revisão em dia' : `Revisar ${String(due)} de hoje`}</ButtonLink>
              )}
              <Button
                variant="secondary"
                onClick={() => {
                  saveFile(notebookMarkdown(filtered, exportDate()), 'text/markdown;charset=utf-8', 'meu-caderno.md');
                }}
              >
                Baixar em Markdown
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  saveFile(notebookPdf(filtered, exportDate()), 'application/pdf', 'meu-caderno.pdf');
                }}
              >
                Baixar em PDF
              </Button>
            </div>
            <label className="flex min-h-11 items-center gap-2 rounded-full bg-off-white px-4 text-plant-black">
              <span className="sr-only">Buscar no caderno</span>
              <input
                type="search"
                value={filter.words}
                onChange={(event) => {
                  change({ words: event.currentTarget.value });
                }}
                placeholder="Buscar nas suas marcações e notas"
                className="w-full bg-transparent outline-none"
              />
            </label>
            <p role="status" className="text-sm text-green-gray">
              {shown.length === 0 ? 'Nenhuma marcação com esses filtros.' : ''}
            </p>
            {shown.map((text) => (
              <section key={text.textId} aria-label={text.textTitle} className="flex flex-col gap-3">
                <h3 className="text-card-title font-bold">{text.textTitle}</h3>
                {text.chapters.map((chapter) => (
                  <div key={chapter.chapterId} className="flex flex-col gap-2">
                    <h4 className="text-xs font-bold tracking-wide text-green-gray uppercase">{chapter.chapterTitle}</h4>
                    <ul className="grid gap-2.5 lg:grid-cols-2">
                      {chapter.marks.map((mark) => (
                        <MarkCard key={mark.id} mark={mark} />
                      ))}
                    </ul>
                  </div>
                ))}
              </section>
            ))}
          </Tile>
        </div>
      )}
    </div>
  );
}

function FilterGroup({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  const id = useId();

  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-0.5">
      <p id={id} className="px-1 text-xs font-bold tracking-wide text-green-gray uppercase">
        {label}
      </p>
      {children}
    </div>
  );
}

interface FilterButtonProps {
  readonly on: boolean;
  readonly count: string;
  readonly dot?: string;
  readonly onClick: () => void;
  readonly children: string;
}

function FilterButton({ on, count, dot, onClick, children }: FilterButtonProps) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={filterClasses(on)}>
      {dot !== undefined && <span aria-hidden="true" className={`size-3 flex-none rounded-full ${dot}`} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <span className="text-xs text-green-gray">{count}</span>
    </button>
  );
}

function MarkCard({ mark }: { readonly mark: NotebookMark }) {
  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-plant-black/30 p-4">
      <span className="flex flex-wrap items-center gap-2 text-xs font-bold tracking-wide uppercase">
        <span aria-hidden="true" className={`size-2.5 rounded-full ${markColorClasses[mark.color].dot}`} />
        {markColorNames[mark.color]}
        {mark.topic !== null && <span className="font-normal normal-case text-og-gold">{`· Tópico: ${mark.topic}`}</span>}
      </span>
      <span className="font-serif italic">{`“${mark.quote}”`}</span>
      {mark.changed && <span className="text-sm text-green-gray">Este trecho mudou no texto depois que você o marcou.</span>}
      {mark.note !== '' && <span className="rounded-xl bg-off-white/6 px-3 py-2 text-sm whitespace-pre-line">{mark.note}</span>}
      {mark.blockId !== null && !mark.changed ? (
        <Link to={bibliotecaPaths.read(mark.textId, mark.chapterId, mark.blockId)} className="text-sm font-semibold text-success-green underline-offset-4 hover:underline">
          Abrir no texto
        </Link>
      ) : (
        <Link to={bibliotecaPaths.read(mark.textId, mark.chapterId)} className="text-sm font-semibold text-success-green underline-offset-4 hover:underline">
          Abrir o capítulo
        </Link>
      )}
    </li>
  );
}
