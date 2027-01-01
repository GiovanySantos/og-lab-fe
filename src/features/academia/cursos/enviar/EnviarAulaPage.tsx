import { useId, useRef, useState } from 'react';

import { PageTitle } from '../../../../components/PageTitle';
import { ErrorMessage } from '../../../../components/QueryStates';
import { Tile, TileEmptyState } from '../../../../components/Tile';
import { ToastProvider } from '../../../../components/Toast';
import { useMediaQuery } from '../../../../lib/useMediaQuery';
import type { TeachingResponse, VideoRequest } from '../../api/recordedCoursesContract';
import { RequestForm } from './RequestForm';
import { RequestsTile } from './RequestsTile';
import { SpaceTile } from './SpaceTile';
import { isTeachingRefusal, useTeaching } from './teachingApi';
import { UploadPanel } from './UploadPanel';

/** The design system's `md`: «Enviar aula» works from here up (desktop only in v1, spec §4). */
const desktopQuery = '(min-width: 48rem)';

export const enviarAulaPath = '/academia/enviar';

/**
 * `/academia/enviar`, «Enviar aula», for a Mestre (`create-content` on `academia`): a mosaic with,
 * on the left, «Espaço de vídeo» over «Seus pedidos» and, on the right, the work tile: «Pedir aula»
 * or, once a request is approved, «Enviar vídeo» with the conversion, the preview and the upload.
 * From `md` the grid is the window's height and the page never scrolls; below it the tiles stack
 * and the work tile says to use a computer.
 */
export function EnviarAulaPage() {
  return (
    <ToastProvider>
      <EnviarAula />
    </ToastProvider>
  );
}

function EnviarAula() {
  const teaching = useTeaching();
  const titleRef = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <title>Enviar aula · OGLAB</title>
      <PageTitle titleRef={titleRef} className="sr-only">
        Enviar aula
      </PageTitle>
      {teaching.data === undefined ? (
        <div className="mt-6 md:mt-0">
          {teaching.isError ? (
            isTeachingRefusal(teaching.error, 'forbidden') ? (
              <ErrorMessage>Só Mestres enviam aulas para a Academia.</ErrorMessage>
            ) : (
              <ErrorMessage
                key={teaching.errorUpdatedAt}
                onRetry={() => {
                  titleRef.current?.focus();
                  void teaching.refetch();
                }}
              >
                Não foi possível carregar seus pedidos de aula.
              </ErrorMessage>
            )
          ) : (
            <p role="status">Carregando seus pedidos de aula…</p>
          )}
        </div>
      ) : (
        <TeachingMosaic teaching={teaching.data} />
      )}
    </>
  );
}

function TeachingMosaic({ teaching }: { readonly teaching: TeachingResponse }) {
  const desktop = useMediaQuery(desktopQuery, true);
  const workTitleId = useId();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // An upload that just ended keeps its panel, with «Aula enviada», until the teacher leaves it.
  const selected = teaching.requests.find(
    (request) => request.id === selectedId && (request.status === 'approved' || request.status === 'uploaded'),
  );

  const openUpload = (request: VideoRequest) => {
    setSelectedId(request.id);
  };

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,auto)_minmax(0,1fr)]">
      <SpaceTile space={teaching.space} limits={teaching.limits} className="md:col-span-5 md:row-start-1" />
      <RequestsTile
        requests={teaching.requests}
        selectedId={selected?.id ?? null}
        onUpload={desktop ? openUpload : null}
        className={`md:col-span-5 md:row-start-2 ${tileFit}`}
      />
      <Tile
        tone="green"
        as="div"
        labelledBy={workTitleId}
        className={`md:col-span-7 md:col-start-6 md:row-span-2 md:row-start-1 ${tileFit}`}
      >
        <WorkTile
          teaching={teaching}
          desktop={desktop}
          selected={selected}
          titleId={workTitleId}
          onClose={() => {
            setSelectedId(null);
          }}
        />
      </Tile>
    </div>
  );
}

interface WorkTileProps {
  readonly teaching: TeachingResponse;
  readonly desktop: boolean;
  readonly selected: VideoRequest | undefined;
  readonly titleId: string;
  readonly onClose: () => void;
}

function WorkTile({ teaching, desktop, selected, titleId, onClose }: WorkTileProps) {
  if (!desktop) {
    return (
      <>
        <h2 id={titleId} className="text-card-title font-bold">
          Pedir aula
        </h2>
        <TileEmptyState
          icon={<span className="text-lg">▭</span>}
          title="Use um computador para enviar aulas."
          hint="O vídeo é convertido no navegador antes do envio, o que pede um computador."
        />
      </>
    );
  }
  if (selected !== undefined) {
    return <UploadPanel key={selected.id} request={selected} titleId={titleId} onClose={onClose} />;
  }
  if (teaching.space.paused) {
    return (
      <>
        <h2 id={titleId} className="text-card-title font-bold">
          Pedir aula
        </h2>
        <TileEmptyState
          icon={<span className="text-lg">❚❚</span>}
          title="Envios pausados."
          hint="O espaço de vídeos da Academia está cheio. Os pedidos voltam quando a equipe liberar mais espaço."
        />
      </>
    );
  }
  if (teaching.courses.length === 0) {
    return (
      <>
        <h2 id={titleId} className="text-card-title font-bold">
          Pedir aula
        </h2>
        <TileEmptyState
          icon={<span className="text-lg">▶</span>}
          title="Nenhum curso seu ainda."
          hint="Peça à equipe para colocar você como professor de um curso."
        />
      </>
    );
  }
  return <RequestForm teaching={teaching} titleId={titleId} />;
}

// From `md` a tile is never taller than its share of the window: what does not fit scrolls inside it.
const tileFit = 'md:min-h-0 md:scroll-inside';
