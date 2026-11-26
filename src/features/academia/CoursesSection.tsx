import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../components/QueryStates';
import { AcademiaSection } from './AcademiaSection';
import { useCourses } from './api/academyQueries';
import { CardList } from './CardList';
import { CourseCard } from './CourseCard';

export function CoursesSection() {
  return (
    <AcademiaSection title="Cursos gravados">
      <CoursesContent />
    </AcademiaSection>
  );
}

function CoursesContent() {
  const query = useCourses();

  if (query.data === undefined) {
    return query.isError && !query.isFetching ? (
      <ErrorMessage
        onRetry={() => {
          void query.refetch();
        }}
      >
        Não foi possível carregar os cursos.
      </ErrorMessage>
    ) : (
      <LoadingMessage>Carregando cursos…</LoadingMessage>
    );
  }

  if (query.data.courses.length === 0) {
    return <EmptyMessage>Nenhum curso disponível no momento.</EmptyMessage>;
  }

  return (
    <CardList>
      {query.data.courses.map((course) => (
        <li key={course.id}>
          <CourseCard course={course} />
        </li>
      ))}
    </CardList>
  );
}
