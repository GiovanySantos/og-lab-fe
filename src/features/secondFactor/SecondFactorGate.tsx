import { type ReactNode, useId, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { PageTitle } from '../../components/PageTitle';
import { Tile, TileTitle } from '../../components/Tile';
import { useSecondFactorStatus } from './api/secondFactorApi';
import type { SecondFactorDevice } from './api/secondFactorContract';
import { CodeForm } from './CodeForm';
import { EnrollFlow } from './EnrollFlow';
import { LostAccessHelp } from './LostAccessHelp';

interface SecondFactorGateProps {
  /** The area's name, its h1 while the gate stands: «Gestão» or «Dados». */
  readonly area: string;
  readonly children: ReactNode;
}

/**
 * The screens of «Gestão» and «Dados» for an admin whose session is not at the level they need
 * (second factor v1): «Confirme que é você» while the account has a device and this session has
 * not confirmed a code, «Ative a verificação em duas etapas» once the requirement started for an
 * account with none. It only serves the UI: the API answers `code-required.json` or
 * `enrollment-required.json` on every request. A status that cannot be read lets the area
 * render, and its own reads show what failed.
 */
export function SecondFactorGate({ area, children }: SecondFactorGateProps) {
  const status = useSecondFactorStatus();

  if (status.isPending) {
    return (
      <>
        <PageTitle className="sr-only">{area}</PageTitle>
        <p role="status" className="mt-6 text-green-gray">
          Verificando acesso…
        </p>
      </>
    );
  }
  if (status.data?.codeRequired === true) {
    return (
      <>
        <PageTitle className="sr-only">{area}</PageTitle>
        <CodeTile devices={status.data.devices} />
      </>
    );
  }
  if (status.data?.enrollmentRequired === true) {
    return (
      <>
        <PageTitle className="sr-only">{area}</PageTitle>
        <EnrollmentTile />
      </>
    );
  }
  return children;
}

function CodeTile({ devices }: { readonly devices: readonly SecondFactorDevice[] }) {
  const titleId = useId();
  const [lost, setLost] = useState(false);

  return (
    <Tile tone="dark" labelledBy={titleId} className="mt-6 w-full max-w-xl">
      <TileTitle id={titleId}>{lost ? 'Sem acesso ao autenticador' : 'Confirme que é você'}</TileTitle>
      {lost ? (
        <>
          <LostAccessHelp />
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setLost(false);
            }}
          >
            Voltar
          </Button>
        </>
      ) : (
        <>
          <p>A Gestão e os Dados pedem o código de 6 dígitos do app autenticador nesta sessão.</p>
          {/* Nothing to do on success: the session's queries read again and the gate opens. */}
          <CodeForm devices={devices} onConfirmed={() => undefined} />
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setLost(true);
            }}
          >
            Perdi acesso aos meus aparelhos
          </Button>
        </>
      )}
    </Tile>
  );
}

function EnrollmentTile() {
  const openerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const [open, setOpen] = useState(false);

  return (
    <Tile tone="gold" labelledBy={titleId} className="mt-6 w-full max-w-xl">
      <TileTitle id={titleId}>Ative a verificação em duas etapas</TileTitle>
      <p>
        A partir de agora, a Gestão e os Dados pedem a verificação em duas etapas. Leva um minuto: você precisa só de um aparelho
        com um app autenticador.
      </p>
      <Button
        ref={openerRef}
        variant="on-gold"
        className="self-start"
        onClick={() => {
          setOpen(true);
        }}
      >
        Ativar agora
      </Button>
      {open && (
        <Dialog
          title="Ativar a verificação em duas etapas"
          size="md"
          returnFocusRef={openerRef}
          onDismiss={() => {
            setOpen(false);
          }}
        >
          {/* On success the status reads again and the gate opens: the dialog leaves with it. */}
          <EnrollFlow
            devices={[]}
            onDone={() => undefined}
            onCancel={() => {
              setOpen(false);
            }}
          />
        </Dialog>
      )}
    </Tile>
  );
}
