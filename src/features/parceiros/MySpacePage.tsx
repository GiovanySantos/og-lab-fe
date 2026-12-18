import { Link, useParams } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useMySpaces } from './api/partnerOwnerApi';
import { partnerFailureTexts } from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { SpaceEditor } from './SpaceEditor';

/**
 * «Meu espaço» at `/parceiros/meu-espaco/:id`: the reader's own space, read from
 * `GET /partners/mine`. A space that is not the reader's answers as not found, as og-lab-be does.
 */
export function MySpacePage() {
  const { id = '' } = useParams();
  const mine = useMySpaces();
  const space = mine.data?.spaces.find((item) => item.id === id);

  if (space !== undefined) {
    return (
      <>
        <title>{`${space.draft.name} · Meu espaço · OGLAB`}</title>
        <SpaceEditor space={space} section={space.section} />
      </>
    );
  }
  return (
    <>
      <title>Meu espaço · OGLAB</title>
      <PageTitle className="sr-only" focusPath={id}>
        Meu espaço
      </PageTitle>
      {mine.isPending ? (
        <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
          <span className="sr-only">Carregando seu espaço…</span>
          <TilePlaceholder className="h-16" />
          <TilePlaceholder className="h-56" />
        </div>
      ) : (
        <Tile tone="dark" label="Meu espaço" className="mt-6 md:mt-0 md:flex-1">
          {mine.isError ? (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title="Não foi possível carregar seu espaço."
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void mine.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          ) : (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={partnerFailureTexts.notFound}>
              <Link to={parceirosPaths.home} className="font-semibold text-success-green underline-offset-4 hover:underline">
                Voltar para Parceiros
              </Link>
            </BodyState>
          )}
        </Tile>
      )}
    </>
  );
}
