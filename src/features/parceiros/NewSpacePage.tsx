import { Navigate, useParams } from 'react-router';

import { Button } from '../../components/Button';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { useMySpaces } from './api/partnerOwnerApi';
import { type MySpaces, type PartnerSectionId, partnerSectionIds } from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { sectionProfiles, spaceOfferIn } from './sectionProfiles';
import { SpaceEditor } from './SpaceEditor';
import { sectionRoles } from './spaceText';

/** A shortcut of the Parceiros entrance, on the page: the secondary button's tonal pill. */
export const shortcutClasses =
  'inline-flex min-h-11 items-center rounded-[1.375rem] border border-transparent bg-off-white/12 px-4 text-sm font-semibold hover:bg-off-white/20';

const sectionOf = (value: string | undefined): PartnerSectionId | undefined => partnerSectionIds.find((id) => id === value);

/**
 * «Criar meu espaço» at `/parceiros/novo-espaco/<seção>` (docs/decisions.md, 2026-12-18, «A space
 * per section, by function»): the section's own form (`SpaceEditor` with no space yet). Reached
 * from the section's card on the entrance, which offers it only where `canCreateIn` names the
 * section. A reader who already keeps a space there is taken to it; one whose account cannot
 * create there is told why. The bare `/parceiros/novo-espaco` goes back to the entrance.
 */
export function NewSpacePage() {
  const { section: param } = useParams();
  const section = sectionOf(param);
  const mine = useMySpaces();

  if (section === undefined) {
    return <Navigate to={parceirosPaths.home} replace />;
  }

  const profile = sectionProfiles[section];

  return (
    <>
      <title>{`${profile.heading} · OGLAB`}</title>
      {mine.isPending ? (
        <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
          <PageTitle className="sr-only">{profile.heading}</PageTitle>
          <span className="sr-only">Carregando seus espaços…</span>
          <TilePlaceholder className="h-56" />
        </div>
      ) : mine.isError ? (
        <Tile tone="dark" label={profile.heading} className="mt-6 md:mt-0 md:flex-1">
          <PageTitle className="sr-only">{profile.heading}</PageTitle>
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title="Não foi possível carregar seus espaços."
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
        </Tile>
      ) : (
        <Offer mine={mine.data} section={section} />
      )}
    </>
  );
}

function Offer({ mine, section }: { readonly mine: MySpaces; readonly section: PartnerSectionId }) {
  const offer = spaceOfferIn(mine, section);
  const profile = sectionProfiles[section];
  const target = mine.canCreateIn.find((item) => item.id === section);

  if (offer?.kind === 'open') {
    return <Navigate to={parceirosPaths.mySpace(offer.id)} replace />;
  }
  if (target !== undefined) {
    return <SpaceEditor space={null} section={target} />;
  }
  return (
    <Tile tone="dark" label={profile.heading} className="mt-6 md:mt-0 md:flex-1">
      <PageTitle className="sr-only">{profile.heading}</PageTitle>
      <BodyState
        role="status"
        icon={<DiaryIcon name="lock" />}
        title={`Sua conta ainda não pode criar um espaço de ${profile.noun}.`}
        hint={`Este espaço é de quem tem a função «${sectionRoles[section]}», dada por um admin.`}
      />
    </Tile>
  );
}
