import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/QueryStates';
import { signOutFailureMessage, useSignOut } from './useSignOut';

/**
 * «Sair» on a panel (`/trocar-senha`): a secondary button that reads «Saindo…» while the request
 * runs. When the server does not confirm, the kit's `ErrorMessage` follows it, with no button of
 * its own, since «Sair» itself is the way to try again. The button keeps its place throughout,
 * so focus stays on it. The side menu's «Sair» is `SessionUser`'s, on the same hook.
 */
export function SignOutButton() {
  const { pending, failures, signOut } = useSignOut();

  return (
    <>
      <Button variant="secondary" onClick={signOut}>
        {pending ? 'Saindo…' : 'Sair'}
      </Button>
      {/* An alert inserted with its text is announced; a new key inserts it anew on each failure. */}
      {failures > 0 && !pending && (
        <ErrorMessage key={failures} className="basis-full">
          {signOutFailureMessage}
        </ErrorMessage>
      )}
    </>
  );
}
