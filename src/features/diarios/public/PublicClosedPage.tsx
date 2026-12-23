import { PageTitle } from '../../../components/PageTitle';

/**
 * Every public diary address while public diaries are closed (decisions, 2026-12-22, LGPD): one
 * message, no request and no link, so nothing on the page leads anywhere or reads any diary.
 */
export function PublicClosedPage() {
  return (
    <div className="pt-8 md:pt-0">
      <title>Diários públicos · OGLAB</title>
      <PageTitle>Os diários públicos estão fechados</PageTitle>
      <p className="mt-2 text-lg text-green-gray">
        Por enquanto, os diários do OG Lab são lidos só por membros, dentro do app.
      </p>
    </div>
  );
}
