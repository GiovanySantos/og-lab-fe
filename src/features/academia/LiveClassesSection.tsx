import { EmptyMessage, ErrorMessage, LoadingMessage } from '../../components/QueryStates';
import { AcademiaSection } from './AcademiaSection';
import { useLiveClasses } from './api/academyQueries';
import { CardList } from './CardList';
import { LiveClassCard } from './LiveClassCard';

export function LiveClassesSection() {
  return (
    <AcademiaSection title="Aulas ao vivo">
      <LiveClassesContent />
    </AcademiaSection>
  );
}

function LiveClassesContent() {
  const query = useLiveClasses();

  if (query.data === undefined) {
    return query.isError && !query.isFetching ? (
      <ErrorMessage
        onRetry={() => {
          void query.refetch();
        }}
      >
        Não foi possível carregar as aulas ao vivo.
      </ErrorMessage>
    ) : (
      <LoadingMessage>Carregando aulas ao vivo…</LoadingMessage>
    );
  }

  if (query.data.liveClasses.length === 0) {
    return <EmptyMessage>Nenhuma aula ao vivo disponível no momento.</EmptyMessage>;
  }

  return (
    <CardList>
      {query.data.liveClasses.map((liveClass) => (
        <li key={liveClass.id}>
          <LiveClassCard liveClass={liveClass} />
        </li>
      ))}
    </CardList>
  );
}
