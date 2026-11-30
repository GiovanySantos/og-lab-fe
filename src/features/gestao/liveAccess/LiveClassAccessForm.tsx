import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { Panel } from '../../../components/Panel';
import { formatLiveDate } from '../../academia/formatLiveDate';
import { type RoleSetChange, adminApi, adminKeys } from '../api/adminApi';
import type { AdminLiveClass, AdminRole } from '../api/adminContract';
import { adminFailureMessage, adminRefusal, staleMessage } from '../api/adminErrors';
import { RoleCheckboxes } from '../RoleCheckboxes';
import { ruleText, toRoleIds, toggled } from '../roleSets';

interface LiveClassAccessFormProps {
  readonly liveClass: AdminLiveClass;
  readonly roles: readonly AdminRole[];
  /** Reads the list again and returns this class as it is now, or `undefined` when it ended. */
  readonly refetchClass: () => Promise<AdminLiveClass | undefined>;
}

/**
 * One class: a `fieldset` named by its title and date, the rule in force, a box per role and
 * «Salvar». The write carries the set this form showed (M3); a 409 `stale.json` reads the list
 * again, shows the current set and says so. Saving with no box checked asks first, since the
 * class then opens to every active account.
 */
export function LiveClassAccessForm({ liveClass, roles, refetchClass }: LiveClassAccessFormProps) {
  const queryClient = useQueryClient();
  const ruleId = useId();
  const [shown, setShown] = useState<readonly string[]>(liveClass.roleIds);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(liveClass.roleIds));
  const [confirming, setConfirming] = useState(false);
  const [notice, setNotice] = useState<{ readonly text: string; readonly alert: boolean } | null>(null);
  const mutation = useMutation({
    mutationFn: (change: RoleSetChange) => adminApi.setLiveClassRoles(liveClass.id, change),
    onSuccess: (saved) => {
      setShown(saved.roleIds);
      setSelected(new Set(saved.roleIds));
      setConfirming(false);
      setNotice({ text: `Acesso salvo. ${ruleText(saved.roleIds, roles)}`, alert: false });
    },
    onError: async (error) => {
      setConfirming(false);
      if (adminRefusal(error) !== 'stale') {
        setNotice({ text: adminFailureMessage(error), alert: true });
        return;
      }

      const current = await refetchClass();

      if (current !== undefined) {
        setShown(current.roleIds);
        setSelected(new Set(current.roleIds));
      }
      setNotice({ text: staleMessage, alert: true });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.liveClasses() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.roles() });
    },
    gcTime: 0,
  });

  const save = () => {
    setNotice(null);
    mutation.mutate({ roleIds: toRoleIds(selected), expectedRoleIds: [...shown] });
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mutation.isPending) {
      return;
    }
    if (selected.size === 0 && shown.length > 0) {
      setConfirming(true);
      return;
    }
    save();
  };

  const legend = `${liveClass.title} · ${formatLiveDate(liveClass.startsAt)}`;

  return (
    <Panel>
      <form method="post" noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <fieldset aria-describedby={ruleId} className="flex min-w-0 flex-col gap-2">
          <legend className="text-card-title font-semibold wrap-break-word">{legend}</legend>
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
          {notice?.alert === true && (
            <Panel tone="alert">
              <p>{notice.text}</p>
            </Panel>
          )}
        </div>
        <p role="status" className="empty:sr-only">
          {notice?.alert === false ? notice.text : ''}
        </p>
        <div>
          <Button type="submit" variant="secondary">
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
          onConfirm={save}
          onCancel={() => {
            setConfirming(false);
          }}
        />
      )}
    </Panel>
  );
}
