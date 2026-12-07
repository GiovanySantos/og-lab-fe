import { PageHeader } from '../components/PageHeader';
import { TextLink } from '../components/TextLink';
import { type HomeLink, academiaHomeLink } from './homeLink';

interface NotFoundPageProps {
  /** Where the page leads back to; the Academia OG by default, the home page in the v0. */
  readonly home?: HomeLink;
}

export function NotFoundPage({ home = academiaHomeLink }: NotFoundPageProps) {
  return (
    <>
      <title>Página não encontrada · OGLAB</title>
      <PageHeader title="Página não encontrada" subtitle="Confira o endereço digitado." />
      <p className="mt-8">
        <TextLink to={home.to}>{home.label}</TextLink>
      </p>
    </>
  );
}
