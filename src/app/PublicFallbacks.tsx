import { useEffect } from 'react';

import { PageTitle } from '../components/PageTitle';

/** The public pages' error boundary: the members' one links to the app's start, this one leads nowhere. */
export function PublicRouteError() {
  return (
    <main id="conteudo" className="px-9 pt-8 pb-16">
      <title>Algo deu errado · OGLAB</title>
      <PageTitle>Algo deu errado</PageTitle>
      <p className="mt-2 text-lg text-green-gray">Não foi possível mostrar esta página. Recarregue ou tente de novo mais tarde.</p>
    </main>
  );
}

/**
 * An address outside `/public`, reached only through the browser's history (nothing on the
 * public pages links there): a full page load, so the members' app starts on its own, with its
 * session, and none of it ever runs inside the public pages.
 */
export function LeavePublicPages() {
  useEffect(() => {
    window.location.replace(window.location.href);
  }, []);
  return null;
}
