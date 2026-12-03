import { PageHeader } from '../../components/PageHeader';
import { CoursesSection } from './CoursesSection';
import { LiveClassesSection } from './LiveClassesSection';

export function AcademiaPage() {
  return (
    <>
      <title>Academia OG · OGLAB</title>
      <PageHeader title="Academia OG" subtitle="Conhecimento que impulsiona sua jornada." />
      <div className="mt-8 flex flex-col gap-12">
        <CoursesSection />
        <LiveClassesSection />
      </div>
    </>
  );
}
