import { useQuery } from '@tanstack/react-query';
import { useLocation, useParams } from 'react-router';

import { Button } from '../../../components/Button';
import { PageHeader } from '../../../components/PageHeader';
import { Tile, TilePlaceholder } from '../../../components/Tile';
import { isContractError } from '../../../lib/httpErrors';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { libraryApi } from '../api/libraryApi';
import { libraryErrors } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { Writer } from './Writer';

const back = { to: bibliotecaPaths.mine, label: 'Voltar a Meus textos' };

/**
 * «Novo texto» and the editor of a Professor's own text, one page (the canvas approved on
 * 2026-12-29): the text is loaded whole, every chapter in order, and written as one document.
 */
export function WriterPage() {
  const { textId } = useParams();
  const state: unknown = useLocation().state;
  // A new text moves to its own address once created; the page that created it goes on as it is.
  const created = typeof state === 'object' && state !== null && 'created' in state && state.created === textId;

  if (textId === undefined || created) {
    return <Writer key="new" loaded={null} />;
  }
  return <LoadedWriter textId={textId} />;
}

function LoadedWriter({ textId }: { readonly textId: string }) {
  const loaded = useQuery({
    queryKey: ['library', 'writer', textId],
    queryFn: async ({ signal }) => {
      const text = await libraryApi.text(textId, signal);
      const chapters = await Promise.all(text.chapters.map((entry) => libraryApi.chapter(textId, entry.id, signal)));
      return { text, chapters };
    },
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });

  if (loaded.isPending) {
    return (
      <div role="status" className="flex flex-col gap-4">
        <PageHeader title="Editar texto" subtitle="" back={back} />
        <span className="sr-only">Carregando o texto…</span>
        <TilePlaceholder className="h-72" />
      </div>
    );
  }
  if (loaded.isError || !loaded.data.text.canEdit) {
    const missing = loaded.isError && isContractError(loaded.error, 404, libraryErrors.notFound);

    return (
      <div className="flex flex-col gap-4">
        <PageHeader title="Editar texto" back={back} />
        <Tile tone="dark" label="Texto">
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title={loaded.isError ? (missing ? 'Este texto não existe ou você não tem acesso a ele.' : 'Não foi possível carregar o texto.') : 'Só quem escreveu este texto pode editá-lo.'}
          >
            {loaded.isError && !missing && (
              <Button
                variant="secondary"
                onClick={() => {
                  void loaded.refetch();
                }}
              >
                Tentar novamente
              </Button>
            )}
          </BodyState>
        </Tile>
      </div>
    );
  }
  return <Writer key={textId} loaded={loaded.data} />;
}
