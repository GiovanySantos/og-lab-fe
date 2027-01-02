import { useMutation } from '@tanstack/react-query';
import { type RefObject, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { FormDialog } from '../../components/FormDialog';
import { ReservedMessage } from '../../components/ReservedMessage';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { signOutFailureMessage, useSignOut } from '../auth/useSignOut';
import { profileApi } from './api/profileApi';
import { isProfileRefusal, profileFailureMessage, profileFailureMessages } from './api/profileContract';
import {
  erasureAdminMessage,
  erasureDate,
  erasurePasswordMissingMessage,
  erasurePasswordWrongMessage,
} from './erasureText';

const passwordMessages: readonly string[] = [erasurePasswordMissingMessage, erasurePasswordWrongMessage];
const requestMessages: readonly string[] = [...profileFailureMessages, erasureAdminMessage];

/**
 * «Excluir minha conta» (docs/specs/profile.md, «Deleting the account»; LGPD): the password,
 * then the account is erased 7 days later with everything it wrote, and every session ends now.
 * Signing in again before then cancels it. Once asked, the dialog says when, and its only way on
 * is «Sair», because the session is already over on the server.
 */
export function ErasureDialog({ onClose, returnFocusRef }: { readonly onClose: () => void; readonly returnFocusRef?: RefObject<HTMLElement | null> }) {
  const introId = useId();
  const doneId = useId();
  const passwordRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const { pending: signingOut, failures, signOut } = useSignOut();
  const erasure = useMutation({
    mutationFn: (password: string) => profileApi.requestErasure(password),
    onError: (failure) => {
      if (isProfileRefusal(failure, 'erasurePasswordWrong')) {
        flushSync(() => {
          setFieldError(erasurePasswordWrongMessage);
          fieldAlert.clear();
        });
        reportFirstInvalid([{ input: passwordRef.current, error: erasurePasswordWrongMessage }], fieldAlert.announceLater);
      }
    },
  });

  if (erasure.data !== undefined) {
    return (
      <Dialog
        title="Pedido de exclusão recebido"
        describedBy={doneId}
        footer={
          <Button onClick={signOut}>{signingOut ? 'Saindo…' : 'Sair'}</Button>
        }
      >
        <p id={doneId} className="mt-4">
          Sua conta e tudo o que você escreveu serão apagados em {erasureDate(erasure.data.eraseAfter)}. Se mudar de ideia, é só entrar de
          novo antes dessa data.
        </p>
        <ReservedMessage
          role="alert"
          className="mt-4"
          messages={[signOutFailureMessage]}
          message={failures > 0 && !signingOut ? signOutFailureMessage : undefined}
        />
      </Dialog>
    );
  }

  const requestError =
    !erasure.isError || isProfileRefusal(erasure.error, 'erasurePasswordWrong')
      ? undefined
      : isProfileRefusal(erasure.error, 'erasureAdmin')
        ? erasureAdminMessage
        : profileFailureMessage(erasure.error);

  return (
    <FormDialog
      title="Excluir minha conta"
      describedBy={introId}
      submitLabel="Excluir conta"
      pendingLabel="Excluindo…"
      pending={erasure.isPending}
      error={requestError}
      errorMessages={requestMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={passwordRef}
      returnFocusRef={returnFocusRef}
      onCancel={onClose}
      onSubmit={(form) => {
        const value = form.get('password');
        const password = typeof value === 'string' ? value : '';
        const refused = password === '' ? erasurePasswordMissingMessage : undefined;

        erasure.reset();
        flushSync(() => {
          setFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: passwordRef.current, error: refused }], fieldAlert.announceLater)) {
          erasure.mutate(password);
        }
      }}
    >
      <div id={introId} className="flex flex-col gap-3">
        <p>
          Sua conta será apagada em 7 dias, com tudo o que você escreveu: diários, mensagens, discussões, salas, fotos, apelido e histórico. Depois
          disso não dá para recuperar.
        </p>
        <p>Você sai de todos os aparelhos agora. Se mudar de ideia, é só entrar de novo antes do fim do prazo.</p>
      </div>
      <TextField need="required"
        ref={passwordRef}
        label="Sua senha"
        name="password"
        type="password"
        autoComplete="current-password"
        error={fieldError}
        errorMessages={passwordMessages}
      />
    </FormDialog>
  );
}
