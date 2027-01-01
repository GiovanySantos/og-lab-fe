import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { RequestAlert } from '../../components/ConfirmDialog';
import { Dialog } from '../../components/Dialog';
import { FormDialog } from '../../components/FormDialog';
import { LinkifiedText } from '../../components/LinkifiedText';
import { Panel } from '../../components/Panel';
import { ErrorMessage } from '../../components/QueryStates';
import { TextAreaField } from '../../components/TextAreaField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { formatRulesDate, homeApi, homeKeys, useRules } from './api/homeApi';
import {
  type RulesReading,
  cleanText,
  homeFailureMessage,
  homeFailureMessages,
  isHomeRefusal,
  longTextMessages,
  rulesTextError,
  rulesTextMax,
} from './api/homeContract';

export const rulesChangedMessage = 'As regras mudaram enquanto você lia. Leia de novo antes de aceitar.';
const acceptFailedMessage = 'Não foi possível registrar o aceite agora. Tente de novo em instantes.';
export const rulesEditStaleMessage = 'As regras mudaram enquanto você editava. Confira o texto atual e salve de novo.';

interface RulesDialogProps {
  readonly isAdmin: boolean;
  readonly onClose: () => void;
  /** The acceptance was recorded: the parent closes the dialog and says «Regras aceitas.». */
  readonly onAccepted: () => void;
}

/**
 * «Regras da comunidade»: the current version's date and full text, «Li e aceito» while it is
 * not accepted, and «Editar regras» for admins. Rules that change while it is open (a reading
 * in the background, or a refused acceptance) show the new text and say so.
 */
export function RulesDialog({ isAdmin, onClose, onAccepted }: RulesDialogProps) {
  const queryClient = useQueryClient();
  const read = useRules();
  const reading = read.data;
  const closeRef = useRef<HTMLButtonElement>(null);
  const descriptionId = useId();
  const [seenVersion, setSeenVersion] = useState<number | null | undefined>(() =>
    reading === undefined ? undefined : (reading.rules?.version ?? null),
  );
  const [editing, setEditing] = useState(false);
  const currentVersion = reading === undefined ? undefined : (reading.rules?.version ?? null);

  // The first reading to arrive is the one the person reads; a later version is a change.
  if (seenVersion === undefined && currentVersion !== undefined) {
    setSeenVersion(currentVersion);
  }

  const changed = seenVersion !== undefined && currentVersion !== undefined && seenVersion !== currentVersion;
  const accept = useMutation({
    mutationFn: (version: number) => homeApi.acceptRules(version),
    onSuccess: () => {
      queryClient.setQueryData<RulesReading>(homeKeys.rules, (current) =>
        current === undefined ? current : { ...current, accepted: true },
      );
      onAccepted();
    },
    onError: (error) => {
      if (isHomeRefusal(error, 'stale')) {
        void queryClient.invalidateQueries({ queryKey: homeKeys.rules });
      }
    },
    gcTime: 0,
  });
  const staleAccept = isHomeRefusal(accept.error, 'stale');

  const body = () => {
    if (reading === undefined) {
      return read.isError && !read.isFetching ? (
        <ErrorMessage
          className="mt-4"
          onRetry={() => {
            void read.refetch();
          }}
        >
          Não foi possível carregar as regras.
        </ErrorMessage>
      ) : (
        <p role="status" className="mt-4">
          Carregando as regras…
        </p>
      );
    }
    if (reading.rules === null) {
      return (
        <p id={descriptionId} className="mt-4">
          As regras ainda não foram publicadas.
        </p>
      );
    }
    return (
      <>
        <p className="mt-1 text-sm text-green-gray">Atualizadas em {formatRulesDate(reading.rules.publishedAt)}</p>
        <div role="alert" className="empty:sr-only">
          {(changed || staleAccept) && !reading.accepted && (
            <Panel tone="alert" className="mt-4">
              <p>{rulesChangedMessage}</p>
            </Panel>
          )}
        </div>
        {/* The text scrolls inside the dialog when long, and the keyboard can scroll it too. */}
        <section
          id={descriptionId}
          tabIndex={0}
          aria-label="Texto das regras"
          className="mt-4 max-h-[50dvh] overflow-y-auto rounded-lg bg-plant-black/40 p-4"
        >
          <LinkifiedText text={reading.rules.text} />
        </section>
        {reading.accepted && <p className="mt-4 text-green-gray">Você aceitou esta versão.</p>}
        {/* While «Li e aceito» shows, its failure has its room kept, so the buttons never move. */}
        <RequestAlert
          className="mt-4"
          error={accept.isError && !staleAccept ? acceptFailedMessage : undefined}
          errorMessages={reading.accepted ? undefined : [acceptFailedMessage]}
        />
      </>
    );
  };

  const rules = reading?.rules ?? null;

  return (
    <Dialog
      title="Regras da comunidade"
      describedBy={reading === undefined ? undefined : descriptionId}
      onDismiss={onClose}
      busy={accept.isPending}
      initialFocusRef={closeRef}
      footer={
        <>
          {rules !== null && reading?.accepted === false && (
            <Button
              onClick={() => {
                if (!accept.isPending) {
                  setSeenVersion(rules.version);
                  accept.mutate(rules.version);
                }
              }}
            >
              {accept.isPending ? 'Aceitando…' : 'Li e aceito'}
            </Button>
          )}
          {isAdmin && reading !== undefined && (
            <Button
              variant="secondary"
              onClick={() => {
                if (!accept.isPending) {
                  setEditing(true);
                }
              }}
            >
              {rules === null ? 'Escrever regras' : 'Editar regras'}
            </Button>
          )}
          <Button
            ref={closeRef}
            variant="secondary"
            onClick={() => {
              if (!accept.isPending) {
                onClose();
              }
            }}
          >
            Fechar
          </Button>
        </>
      }
    >
      {body()}
      {editing && reading !== undefined && (
        <RulesEditDialog
          reading={reading}
          onCancel={() => {
            setEditing(false);
          }}
          onSaved={(saved) => {
            setSeenVersion(saved.rules?.version ?? null);
            setEditing(false);
          }}
        />
      )}
    </Dialog>
  );
}

interface RulesEditDialogProps {
  /** The reading the admin edits: its version is the `expectedVersion` sent. */
  readonly reading: RulesReading;
  readonly onSaved: (reading: RulesReading) => void;
  readonly onCancel: () => void;
}

/** «Editar regras» or «Escrever regras»: one long «Texto»; every saved change publishes a new version. */
export function RulesEditDialog({ reading, onSaved, onCancel }: RulesEditDialogProps) {
  const queryClient = useQueryClient();
  const textRef = useRef<HTMLTextAreaElement>(null);
  const noteId = useId();
  const [error, setError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: ({ text, expectedVersion }: { readonly text: string; readonly expectedVersion: number }) =>
      homeApi.saveRules(text, expectedVersion),
    onSuccess: (saved) => {
      queryClient.setQueryData(homeKeys.rules, saved);
      onSaved(saved);
    },
    onError: (failure) => {
      if (isHomeRefusal(failure, 'stale')) {
        void queryClient.invalidateQueries({ queryKey: homeKeys.rules });
      }
    },
    gcTime: 0,
  });

  const handleSubmit = (form: FormData) => {
    const value = form.get('text');
    const text = typeof value === 'string' ? value : '';
    const fieldError = rulesTextError(text);

    mutation.reset();
    flushSync(() => {
      setError(fieldError);
      fieldAlert.clear();
    });

    if (!reportFirstInvalid([{ input: textRef.current, error: fieldError }], fieldAlert.announceLater)) {
      mutation.mutate({ text: cleanText(text), expectedVersion: reading.rules?.version ?? 0 });
    }
  };

  const requestError = !mutation.isError
    ? undefined
    : isHomeRefusal(mutation.error, 'stale')
      ? rulesEditStaleMessage
      : homeFailureMessage(mutation.error);

  return (
    <FormDialog
      title={reading.rules === null ? 'Escrever regras' : 'Editar regras'}
      describedBy={noteId}
      submitLabel="Salvar"
      pendingLabel="Salvando…"
      pending={mutation.isPending}
      error={requestError}
      errorMessages={[...homeFailureMessages, rulesEditStaleMessage]}
      fieldAlert={fieldAlert.text}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      initialFocusRef={textRef}
    >
      <p id={noteId}>Salvar publica uma nova versão, e todos precisam aceitar de novo.</p>
      <TextAreaField need="required"
        ref={textRef}
        label="Texto"
        name="text"
        maxLength={rulesTextMax}
        defaultValue={reading.rules?.text ?? ''}
        error={error}
        errorMessages={longTextMessages(rulesTextMax)}
        sizeClassName="min-h-64"
      />
    </FormDialog>
  );
}
