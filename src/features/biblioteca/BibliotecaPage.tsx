import { useId, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { ButtonLink } from '../../components/ButtonLink';
import { PageHeader } from '../../components/PageHeader';
import { ProgressBar } from '../../components/ProgressBar';
import { StatusBadge } from '../../components/StatusBadge';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { RetryButton } from '../parceiros/partnerParts';
import { useMyTexts, useNotebook, useShelf } from './api/libraryApi';
import type { MyText, ShelfText } from './api/libraryContract';
import { bibliotecaPaths } from './bibliotecaPaths';
import { Cover } from './Cover';
import { shortDate, textMeta, textOnlyNote, textStatusLabels } from './libraryText';

/**
 * The Biblioteca's shelf (the canvas approved by the owner on 2026-12-28, «Biblioteca de
 * estudos»): «Continuar lendo», the topics and the covers. A Professor also gets «Meus textos»
 * «Escrever texto» and «Enviar arquivo», shown only once og-lab-be answers `GET /library/mine` (reading 2),
 * and a reader who may mark gets «Meu caderno», once `GET /library/marks` answers (reading 14).
 */
export function BibliotecaPage() {
  const [params] = useSearchParams();
  const mine = useMyTexts();
  const canWrite = mine.data !== undefined;
  const notebook = useNotebook();
  const tab = canWrite && params.get('aba') === 'meus' ? 'meus' : 'estante';

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <title>Biblioteca · OGLAB</title>
      <PageHeader title="Biblioteca" subtitle="Textos dos Professores para estudar no seu ritmo." />
      <div className="flex flex-wrap items-center gap-2.5">
        {canWrite && (
          <nav aria-label="Biblioteca" className="flex gap-1 rounded-full bg-forest-green p-1">
            <TabLink to={bibliotecaPaths.home} current={tab === 'estante'}>
              Estante
            </TabLink>
            <TabLink to={bibliotecaPaths.mine} current={tab === 'meus'}>
              Meus textos
            </TabLink>
          </nav>
        )}
        {(canWrite || notebook.isSuccess) && (
          <div className="ml-auto flex flex-wrap gap-2.5">
            {notebook.isSuccess && (
              <ButtonLink variant="secondary" to={bibliotecaPaths.notebook}>
                Meu caderno
              </ButtonLink>
            )}
            {canWrite && (
              <>
                <ButtonLink variant="secondary" to={bibliotecaPaths.newText}>
                  Escrever texto
                </ButtonLink>
                <ButtonLink to={bibliotecaPaths.send}>Enviar arquivo</ButtonLink>
              </>
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-4 md:min-h-0 md:flex-1 md:scroll-inside">
        {tab === 'meus' ? <MyTexts texts={mine.data ?? []} /> : <Shelf />}
      </div>
    </div>
  );
}

function TabLink({ to, current, children }: { readonly to: string; readonly current: boolean; readonly children: string }) {
  return (
    <Link
      to={to}
      aria-current={current ? 'page' : undefined}
      className={`rounded-full px-4 py-2 font-semibold ${current ? 'bg-off-white text-plant-black' : 'text-off-white hover:bg-off-white/10'}`}
    >
      {children}
    </Link>
  );
}

function Shelf() {
  const shelf = useShelf();
  const [topic, setTopic] = useState<string | null>(null);
  const shelfTitleId = useId();
  const readingTitleId = useId();

  if (shelf.isPending) {
    return (
      <div role="status" className="flex flex-col gap-2.5">
        <span className="sr-only">Carregando a estante…</span>
        <TilePlaceholder className="h-32" />
        <TilePlaceholder className="h-72" />
      </div>
    );
  }
  if (shelf.isError) {
    return (
      <Tile tone="dark" label="Estante">
        <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível carregar a estante." hint="Tente de novo em alguns segundos.">
          <RetryButton
            onRetry={() => {
              void shelf.refetch();
            }}
          />
        </BodyState>
      </Tile>
    );
  }

  const texts = shelf.data;

  if (texts.length === 0) {
    return (
      <Tile tone="dark" label="Estante">
        <BodyState
          icon={<DiaryIcon name="leaf" />}
          title="Nenhum texto na estante ainda."
          hint="Quando um Professor publicar um texto que você pode ler, ele aparece aqui."
        />
      </Tile>
    );
  }

  const reading = texts.filter((text) => text.progress !== null && text.progress.percent < 100);
  const topics = [...new Set(texts.map((text) => text.topic).filter((each) => each !== ''))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const shown = topic === null ? texts : texts.filter((text) => text.topic === topic);

  return (
    <>
      {reading.length > 0 && (
        <Tile tone="deep-green" labelledBy={readingTitleId}>
          <h2 id={readingTitleId} className="text-card-title font-bold">
            Continuar lendo
          </h2>
          <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {reading.map((text) => (
              <ReadingCard key={text.id} text={text} />
            ))}
          </ul>
        </Tile>
      )}
      <Tile tone="dark" labelledBy={shelfTitleId}>
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 id={shelfTitleId} className="text-card-title font-bold">
            Estante
          </h2>
          <p className="text-sm text-green-gray">{texts.length === 1 ? '1 texto' : `${String(texts.length)} textos`}</p>
        </div>
        {topics.length > 0 && (
          <div role="group" aria-label="Temas" className="flex flex-wrap gap-2">
            {[null, ...topics].map((each) => (
              <button
                key={each ?? ''}
                type="button"
                aria-pressed={topic === each}
                onClick={() => {
                  setTopic(each);
                }}
                className={`min-h-11 cursor-pointer rounded-full px-4 text-sm font-semibold ${topic === each ? 'bg-off-white text-plant-black' : 'bg-off-white/10 text-off-white hover:bg-off-white/20'}`}
              >
                {each ?? 'Todos'}
              </button>
            ))}
          </div>
        )}
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {shown.map((text) => (
            <li key={text.id}>
              <Link to={bibliotecaPaths.text(text.id)} className="group flex flex-col gap-2 rounded-xl">
                <Cover text={text} className="transition-transform motion-safe:group-hover:-translate-y-0.5" />
                <span className="font-semibold wrap-break-word">{text.title}</span>
                <span className="text-sm text-green-gray">{textMeta(text)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="text-sm text-green-gray">{textOnlyNote}</p>
      </Tile>
    </>
  );
}

function ReadingCard({ text }: { readonly text: ShelfText }) {
  const percent = text.progress?.percent ?? 0;

  return (
    <li className="flex gap-3 rounded-xl bg-plant-black/25 p-3">
      <Cover text={text} size="small" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Link to={bibliotecaPaths.read(text.id, text.progress?.chapterId)} className="font-semibold wrap-break-word hover:underline">
          {text.title}
        </Link>
        <span className="text-sm">{`${String(percent)}% lido`}</span>
        <ProgressBar label={`Progresso de ${text.title}`} percent={percent} />
      </div>
    </li>
  );
}

function MyTexts({ texts }: { readonly texts: readonly MyText[] }) {
  const titleId = useId();

  return (
    <Tile tone="dark" labelledBy={titleId}>
      <h2 id={titleId} className="text-card-title font-bold">
        Meus textos
      </h2>
      {texts.length === 0 ? (
        <BodyState
          icon={<DiaryIcon name="pen" />}
          title="Você ainda não escreveu nenhum texto."
          hint="Escreva no app, capítulo por capítulo, e publique quando quiser."
        />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {texts.map((text) => (
            <li key={text.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-plant-black/25 p-3">
              <Cover text={text} size="small" />
              <div className="flex min-w-40 flex-1 flex-col gap-1">
                <span className="font-semibold wrap-break-word">{text.title}</span>
                <span className="text-sm text-green-gray">{`${textMeta(text)} · atualizado em ${shortDate(text.updatedAt)}`}</span>
                <span>
                  <StatusBadge tone={text.status === 'published' ? 'standard' : 'muted'}>{textStatusLabels[text.status]}</StatusBadge>
                </span>
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <ButtonLink variant="secondary" to={bibliotecaPaths.edit(text.id)} aria-label={`Editar ${text.title}`}>
                  Editar
                </ButtonLink>
                <ButtonLink variant="secondary" to={bibliotecaPaths.text(text.id)} aria-label={`Ver ${text.title}`}>
                  Ver
                </ButtonLink>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Tile>
  );
}
