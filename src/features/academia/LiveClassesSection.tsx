import { AcademiaSection, type SectionMessages } from './AcademiaSection';
import { useLiveClasses } from './api/academyQueries';
import { CardList } from './CardList';
import { LiveClassCard } from './LiveClassCard';

const messages: SectionMessages = {
  loading: 'Carregando aulas ao vivo…',
  loaded: 'Aulas ao vivo carregadas',
  empty: 'Nenhuma aula ao vivo disponível no momento.',
  error: 'Não foi possível carregar as aulas ao vivo.',
};

export function LiveClassesSection() {
  const query = useLiveClasses();

  return (
    <AcademiaSection title="Aulas ao vivo" messages={messages} query={query}>
      {(liveClasses) => (
        <CardList columns={3}>
          {liveClasses.map((liveClass) => (
            <li key={liveClass.id}>
              <LiveClassCard liveClass={liveClass} />
            </li>
          ))}
        </CardList>
      )}
    </AcademiaSection>
  );
}
