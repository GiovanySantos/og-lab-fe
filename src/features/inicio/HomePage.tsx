import { PageHeader } from '../../components/PageHeader';

interface HomePageProps {
  /** Who to greet: the signed-in person's name or e-mail; «Olá!» alone without one. */
  readonly name?: string | undefined;
}

/** «Início»: for now only a greeting, by name or e-mail (decisions, 2026-12-08). */
export function HomePage({ name }: HomePageProps) {
  const trimmed = name?.trim() ?? '';

  return (
    <>
      <title>Início · OGLAB</title>
      <PageHeader title={trimmed === '' ? 'Olá!' : `Olá, ${trimmed}!`} />
    </>
  );
}
