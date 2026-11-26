import { ProgressBar } from '../../components/ProgressBar';
import { type StatusTone, StatusBadge } from '../../components/StatusBadge';
import { UnavailableAction } from '../../components/UnavailableAction';
import { AcademiaCard } from './AcademiaCard';
import type { Course, CourseProgressStatus } from './api/academyContract';

interface ProgressView {
  readonly label: string;
  readonly tone: StatusTone;
  readonly action: string;
}

const progressViews: Readonly<Record<CourseProgressStatus, ProgressView>> = {
  notStarted: { label: 'Não iniciado', tone: 'muted', action: 'Começar curso' },
  inProgress: { label: 'Em andamento', tone: 'standard', action: 'Continuar curso' },
  completed: { label: 'Concluído', tone: 'standard', action: 'Rever curso' },
};

function formatLessonCount(lessonCount: number): string {
  return lessonCount === 1 ? '1 aula gravada' : `${String(lessonCount)} aulas gravadas`;
}

interface CourseCardProps {
  readonly course: Course;
}

export function CourseCard({ course }: CourseCardProps) {
  const view = progressViews[course.progress.status];

  return (
    <AcademiaCard
      title={course.title}
      footer={
        <UnavailableAction label={view.action} note="Em breve: detalhe do curso na próxima etapa" />
      }
    >
      <p className="mt-2 text-green-gray">{formatLessonCount(course.lessonCount)}</p>
      <div className="mt-3 flex items-center justify-between gap-3">
        <StatusBadge tone={view.tone}>{view.label}</StatusBadge>
        <span className="text-sm font-semibold">{`${String(course.progress.percent)}%`}</span>
      </div>
      <div className="mt-3">
        <ProgressBar label={`Progresso de ${course.title}`} percent={course.progress.percent} />
      </div>
    </AcademiaCard>
  );
}
