import { PageHeader } from '../../components/PageHeader';

interface HomePageProps {
  /** The signed-in person's name; none in the v0, which has no session yet. */
  readonly name?: string | undefined;
}

/** «Início»: for now only a greeting, by name once there is a session (decisions, 2026-12-07). */
export function HomePage({ name }: HomePageProps) {
  const trimmed = name?.trim() ?? '';

  return (
    <>
      <title>Início · OGLAB</title>
      <PageHeader title={trimmed === '' ? 'Olá!' : `Olá, ${trimmed}!`} />
    </>
  );
}
