import { PageTitle } from '../../../components/PageTitle';

/**
 * Any other address under `/public`: the not-found page. It has no link, since nothing on the
 * public pages leads into the members' area and the public list is closed (decisions, 2026-12-22).
 */
export function PublicNotFoundPage() {
  return (
    <div className="pt-8 md:pt-0">
      <title>Página não encontrada · OGLAB</title>
      <PageTitle>Página não encontrada</PageTitle>
      <p className="mt-2 text-lg text-green-gray">Confira o endereço digitado.</p>
    </div>
  );
}
