import { Link } from 'react-router';

import { PageHeader } from '../components/PageHeader';

export function NotFoundPage() {
  return (
    <>
      <title>Página não encontrada · OGLAB</title>
      <PageHeader title="Página não encontrada" subtitle="Confira o endereço digitado." />
      <p className="mt-8">
        <Link
          to="/academia"
          className="rounded-sm font-semibold text-success-green underline underline-offset-4"
        >
          Ir para a Academia OG
        </Link>
      </p>
    </>
  );
}
