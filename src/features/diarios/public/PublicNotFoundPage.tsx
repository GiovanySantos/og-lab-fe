import { PageTitle } from '../../../components/PageTitle';
import { TextLink } from '../../../components/TextLink';
import { publicDiariesPath } from './publicPaths';

/**
 * Any other address under `/public`: the not-found page, whose only link goes to the public
 * list, since nothing on the public pages leads into the members' area.
 */
export function PublicNotFoundPage() {
  return (
    <div className="pt-8 md:pt-0">
      <title>Página não encontrada · OGLAB</title>
      <PageTitle>Página não encontrada</PageTitle>
      <p className="mt-2 text-lg text-green-gray">Confira o endereço digitado.</p>
      <p className="mt-8">
        <TextLink to={publicDiariesPath}>Ver diários públicos</TextLink>
      </p>
    </div>
  );
}
