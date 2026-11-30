import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { Panel } from '../../../components/Panel';
import { useLiveText } from '../../../components/useLiveText';
import { formatLiveDate } from '../../academia/formatLiveDate';
import { type RoleSetChange, adminApi, adminKeys } from '../api/adminApi';
import type { AdminLiveClass, AdminRole } from '../api/adminContract';
import { adminFailureMessage, adminRefusal, staleMessage } from '../api/adminErrors';
import { RoleCheckboxes } from '../RoleCheckboxes';
import { roleSetKey, ruleText, toRoleIds, toggled } from '../roleSets';

interface LiveClassAccessFormProps {
  readonly liveClass: AdminLiveClass;
  readonly roles: readonly AdminRole[];
  /** Reads the list again and returns this class as it is now, or `undefined` when it ended. */
  readonly refetchClass: () => Promise<AdminLiveClass | undefined>;
}

/**
 * One class: a `fieldset` whose legend holds the class's h2 (title and date), the rule in
 * force, a box per role and «Salvar», described by that h2 so each class's button stays
 * distinct. The write carries the set this form showed (M3); a 409 `stale.json` reads the list
 * again, shows the current set and says so. Saving with no box checked asks first, since the
 * class then opens to every active account; a failure there stays in that dialog.
 */
export function LiveClassAccessForm({ liveClass, roles, refetchClass }: LiveClassAccessFormProps) {
  const queryClient = useQueryClient();
  const ruleId = useId();
  const titleId = useId();
  const [shown, setShown] = useState<readonly string[]>(liveClass.roleIds);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(liveClass.roleIds));
  // The class's set this form last took from the list (see the resync below).
  const [syncedKey, setSyncedKey] = useState(() => roleSetKey(liveClass.roleIds));
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState<string | undefined>(undefined);
  const [alertText, setAlertText] = useState<string | null>(null);
  const status = useLiveText();
  const mutation = useMutation({
    mutationFn: (change: RoleSetChange) => adminApi.setLiveClassRoles(liveClass.id, change),
    onSuccess: (saved) => {
      setShown(saved.roleIds);
      setSelected(new Set(saved.roleIds));
      setConfirming(false);
      // Written after the dialog, if any, gave focus back to «Salvar».
      status.announceLater(`Acesso salvo. ${ruleText(saved.roleIds, roles)}`);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.liveClasses() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.roles() });
    },
    gcTime: 0,
  });

  /*
   * The list is read again after every write, another class's included. A form with no edit in
   * progress follows the class's current set, so its rule in words is never an old one; an edit
   * in progress keeps its boxes, and its save then meets the 409 `stale.json` and reads again.
   */
  const listKey = roleSetKey(liveClass.roleIds);
  const editing = mutation.isPending || confirming || roleSetKey(selected) !== roleSetKey(shown);

  if (listKey !== syncedKey && !editing) {
    setSyncedKey(listKey);
    setShown(liveClass.roleIds);
    setSelected(new Set(liveClass.roleIds));
  }

  const handleFailure = async (error: unknown, fromDialog: boolean) => {
    if (adminRefusal(error) !== 'stale') {
      // The dialog stays open with its own alert, so the person reads it and chooses.
      if (fromDialog) {
        setConfirmError(adminFailureMessage(error));
      } else {
        setAlertText(adminFailureMessage(error));
      }
      return;
    }

    // The set on screen is out of date: the dialog closes and the form shows the current one.
    setConfirming(false);
    const current = await refetchClass();

    if (current !== undefined) {
      setShown(current.roleIds);
      setSelected(new Set(current.roleIds));
    }
    setAlertText(staleMessage);
  };

  const save = (fromDialog: boolean) => {
    setAlertText(null);
    setConfirmError(undefined);
    status.clear();
    mutation.mutate(
      { roleIds: toRoleIds(selected), expectedRoleIds: [...shown] },
      {
        onError: (error) => {
          void handleFailure(error, fromDialog);
        },
      },
    );
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }
    if (selected.size === 0 && shown.length > 0) {
      setConfirmError(undefined);
      setConfirming(true);
      return;
    }
    save(false);
  };

  const legend = `${liveClass.title} · ${formatLiveDate(liveClass.startsAt)}`;

  return (
    <Panel>
      <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <fieldset aria-describedby={ruleId} className="flex min-w-0 flex-col gap-2">
          {/* A heading inside the legend: it names the group and gives the page its outline. */}
          <legend className="wrap-break-word">
            <h2 id={titleId} className="text-card-title font-semibold">
              {legend}
            </h2>
          </legend>
          <p id={ruleId} className="text-green-gray">
            {ruleText(shown, roles)}
          </p>
          <RoleCheckboxes
            legend="Cargos que dão acesso"
            roles={roles}
            selected={selected}
            onChange={(roleId, checked) => {
              setSelected((current) => toggled(current, roleId, checked));
            }}
          />
        </fieldset>
        <div role="alert" className="empty:sr-only">
          {alertText !== null && (
            <Panel tone="alert">
              <p>{alertText}</p>
            </Panel>
          )}
        </div>
        <p role="status" className="empty:sr-only">
          {status.text}
        </p>
        <div>
          <Button type="submit" variant="secondary" aria-describedby={titleId}>
            {mutation.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </form>
      {confirming && (
        <ConfirmDialog
          title={`Abrir «${liveClass.title}» a todas as contas ativas?`}
          message="Sem cargos marcados, a aula fica aberta a todas as contas ativas."
          confirmLabel="Salvar sem cargos"
          pendingLabel="Salvando…"
          pending={mutation.isPending}
          error={confirmError}
          onConfirm={() => {
            save(true);
          }}
          onCancel={() => {
            setConfirmError(undefined);
            setConfirming(false);
          }}
        />
      )}
    </Panel>
  );
}
