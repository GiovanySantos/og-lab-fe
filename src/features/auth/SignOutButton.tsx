import { useRef, useState } from 'react';

import { Button, type ButtonVariant } from '../../components/Button';
import { useSession } from './useSession';

interface SignOutButtonProps {
  /** `bar` on the top bar, `secondary` on a panel. */
  readonly variant: ButtonVariant;
}

/**
 * «Sair», which waits for the server (spec «Screens»): «Saindo…» while the request runs, then
 * the login page; when the server does not confirm, the session stays and an alert after the
 * button says so. The button keeps its place throughout, so focus stays on it.
 */
export function SignOutButton({ variant }: SignOutButtonProps) {
  const { signOut } = useSession();
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  // How many attempts failed: each failure mounts a new alert, so a repeat is read again.
  const [failures, setFailures] = useState(0);

  const handleClick = async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    const confirmed = await signOut();
    inFlight.current = false;
    if (!confirmed) {
      setPending(false);
      setFailures((count) => count + 1);
    }
  };

  return (
    <>
      <Button variant={variant} onClick={() => void handleClick()}>
        {pending ? 'Saindo…' : 'Sair'}
      </Button>
      {failures > 0 && !pending && (
        // Like the kit's ErrorMessage: an alert inserted with its text is announced.
        <p key={failures} role="alert" className={`basis-full ${variant === 'bar' ? 'text-right' : ''}`}>
          Não foi possível sair agora. Verifique a conexão e tente de novo.
        </p>
      )}
    </>
  );
}
