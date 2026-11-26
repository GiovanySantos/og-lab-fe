import { AcademiaSection, type SectionMessages } from './AcademiaSection';
import { useCourses } from './api/academyQueries';
import { CardList } from './CardList';
import { CourseCard } from './CourseCard';

const messages: SectionMessages = {
  loading: 'Carregando cursos…',
  loaded: 'Cursos carregados',
  empty: 'Nenhum curso disponível no momento.',
  error: 'Não foi possível carregar os cursos.',
};

export function CoursesSection() {
  const query = useCourses();

  return (
    <AcademiaSection title="Cursos gravados" messages={messages} query={query}>
      {(courses) => (
        <CardList columns={3}>
          {courses.map((course) => (
            <li key={course.id}>
              <CourseCard course={course} />
            </li>
          ))}
        </CardList>
      )}
    </AcademiaSection>
  );
}
