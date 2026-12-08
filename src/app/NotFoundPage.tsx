import { PageHeader } from '../components/PageHeader';
import { TextLink } from '../components/TextLink';

export function NotFoundPage() {
  return (
    <>
      <title>Página não encontrada · OGLAB</title>
      <PageHeader title="Página não encontrada" subtitle="Confira o endereço digitado." />
      <p className="mt-8">
        <TextLink to="/">Ir para o início</TextLink>
      </p>
    </>
  );
}
