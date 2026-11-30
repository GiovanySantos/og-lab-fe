import { ErrorMessage } from '../../components/QueryStates';
import { adminRefusal, noStaffAccessMessage } from './api/adminErrors';

interface ReadFailureProps {
  readonly error: unknown;
  /** «Não foi possível carregar as pessoas.» */
  readonly message: string;
  readonly onRetry: () => void;
}

/**
 * A failed staff read: «Tentar novamente», or, for a 403 `forbidden.json`, «Sua conta não tem
 * acesso à gestão.» alone, since trying again cannot fix it.
 */
export function ReadFailure({ error, message, onRetry }: ReadFailureProps) {
  return adminRefusal(error) === 'forbidden' ? (
    <ErrorMessage>{noStaffAccessMessage}</ErrorMessage>
  ) : (
    <ErrorMessage onRetry={onRetry}>{message}</ErrorMessage>
  );
}
