import { PageHeader } from '../../components/PageHeader';
import { AcademiaSection } from './AcademiaSection';

export function AcademiaPage() {
  return (
    <>
      <title>Academia OG · OGLAB</title>
      <PageHeader title="Academia OG" subtitle="Conhecimento que impulsiona sua jornada." />
      <div className="mt-8 flex flex-col gap-12">
        <AcademiaSection title="Cursos gravados" />
        <AcademiaSection title="Aulas ao vivo" />
      </div>
    </>
  );
}
