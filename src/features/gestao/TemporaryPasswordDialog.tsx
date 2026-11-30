import { useId, useState } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { useLiveText } from '../../components/useLiveText';

interface TemporaryPasswordDialogProps {
  /** After «Nova pessoa»: the description starts with «Conta criada.». */
  readonly created: boolean;
  /** Whose password it is: «Elisa Prado». */
  readonly personName: string;
  readonly password: string;
  /** A reset of an inactive account: it stays deactivated (Tech Lead, 2026-11-30). */
  readonly accountInactive: boolean;
  readonly onClose: () => void;
}

/**
 * The temporary password after «Nova pessoa» or «Redefinir senha», shown once (spec «Screens»,
 * T10). It lives only in the page's dialog state while this dialog is open: never in the query
 * cache, a mutation's variables or data, the URL or a log. Closing it forgets it.
 */
export function TemporaryPasswordDialog({
  created,
  personName,
  password,
  accountInactive,
  onClose,
}: TemporaryPasswordDialogProps) {
  const noteId = useId();
  const inactiveId = useId();
  const copyStatus = useLiveText();
  const [copyFailed, setCopyFailed] = useState(false);

  // Emptied, then written a frame later, so a second «Senha copiada.» is read again.
  const copy = async () => {
    copyStatus.clear();
    try {
      await navigator.clipboard.writeText(password);
      setCopyFailed(false);
      copyStatus.announceLater('Senha copiada.');
    } catch {
      setCopyFailed(true);
      copyStatus.announceLater('Não foi possível copiar. Selecione a senha e copie.');
    }
  };

  return (
    <Dialog
      title={`Senha temporária de ${personName}`}
      describedBy={accountInactive ? `${noteId} ${inactiveId}` : noteId}
      onDismiss={onClose}
    >
      <p id={noteId} className="mt-4">
        {created ? 'Conta criada. ' : ''}Esta senha aparece só agora. Entregue à pessoa pelo canal combinado; no
        primeiro acesso ela cria uma senha própria. Vale por 7 dias.
      </p>
      {accountInactive && (
        <p id={inactiveId} className="mt-3">
          A conta continua desativada: a pessoa só consegue entrar depois de «Reativar».
        </p>
      )}
      <p className="mt-4 rounded-lg border border-action-green px-4 py-3 text-card-title font-semibold tracking-wider break-all">
        <span className="sr-only">Senha temporária: </span>
        {/*
          Never translated or spell-checked by the browser: it is read and typed as is. Only the
          password selects as one word, so a copy never carries the screen-reader prefix.
        */}
        <span translate="no" spellCheck={false} className="select-all">
          {password}
        </span>
      </p>
      {/* A failed copy is an error, in the fields' alert red; success stays quiet. */}
      <p role="status" className={`mt-2 min-h-6 ${copyFailed ? 'text-alert-red' : 'text-green-gray'}`}>
        {copyStatus.text}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={() => void copy()}>Copiar senha</Button>
        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      </div>
    </Dialog>
  );
}
