import { useId, useState } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';

interface TemporaryPasswordDialogProps {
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
export function TemporaryPasswordDialog({ personName, password, accountInactive, onClose }: TemporaryPasswordDialogProps) {
  const noteId = useId();
  const [copyStatus, setCopyStatus] = useState('');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(password);
      setCopyStatus('Senha copiada.');
    } catch {
      setCopyStatus('Não foi possível copiar. Selecione a senha e copie.');
    }
  };

  return (
    <Dialog title={`Senha temporária de ${personName}`} describedBy={noteId} onDismiss={onClose}>
      <p id={noteId} className="mt-4">
        Esta senha aparece só agora. Entregue à pessoa pelo canal combinado; no primeiro acesso ela cria uma senha
        própria. Vale por 7 dias.
      </p>
      {accountInactive && (
        <p className="mt-3">A conta continua desativada: a pessoa só consegue entrar depois de «Reativar».</p>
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
      <p role="status" className="mt-2 min-h-6 text-green-gray">
        {copyStatus}
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => void copy()}>
          Copiar senha
        </Button>
        <Button onClick={onClose}>Fechar</Button>
      </div>
    </Dialog>
  );
}
