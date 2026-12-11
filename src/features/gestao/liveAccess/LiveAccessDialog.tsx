import { useQueryClient } from '@tanstack/react-query';
import { type Ref, type SubmitEvent, useId, useRef, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog, RequestAlert } from '../../../components/ConfirmDialog';
import { Dialog } from '../../../components/Dialog';
import { adminApi, adminKeys } from '../api/adminApi';
import type { AdminLiveClass, AdminRole } from '../api/adminContract';
import { adminFailureMessage, adminRefusal, staleMessage } from '../api/adminErrors';
import { formatReportInstant } from '../reports/reportFormat';
import { RoleCheckboxes } from '../RoleCheckboxes';
import { byStart, roleSetKey, ruleText, toRoleIds, toggled } from '../roleSets';

interface LiveAccessDialogProps {
  /** Every class that has not ended, restricted ones included (Q3 (b)). */
  readonly liveClasses: readonly AdminLiveClass[];
  readonly roles: readonly AdminRole[];
  /** Reads the list again after a failed save and returns it, or `undefined` when that read failed. */
  readonly refetchClasses: () => Promise<readonly AdminLiveClass[] | undefined>;
  readonly onDone: (status: string) => void;
  readonly onCancel: () => void;
}

/** One class's role set: as the server last answered it (`shown`) and as the boxes are now. */
interface ClassSets {
  readonly shown: readonly string[];
  readonly selected: ReadonlySet<string>;
}

function setsOf(liveClasses: readonly AdminLiveClass[]): ReadonlyMap<string, ClassSets> {
  return new Map(liveClasses.map((liveClass) => [liveClass.id, { shown: liveClass.roleIds, selected: new Set(liveClass.roleIds) }]));
}

function changed(sets: ClassSets): boolean {
  return roleSetKey(sets.selected) !== roleSetKey(sets.shown);
}

/** The class's line in a list: «História e cultura · 16/12/2026 18:00». */
function classLabel(liveClass: AdminLiveClass): string {
  return `${liveClass.title} · ${formatReportInstant(liveClass.startsAt)}`;
}

interface SaveFailure {
  readonly liveClass: AdminLiveClass;
  readonly error: unknown;
}

/** «Não foi possível salvar «A». As outras aulas foram salvas.», then why. */
function failureText(failures: readonly SaveFailure[], attempted: number): string | undefined {
  const first = failures[0];

  if (first === undefined) {
    return undefined;
  }

  const titles = failures.map((failure) => `«${failure.liveClass.title}»`).join(', ');
  const others = failures.length < attempted ? ' As outras aulas foram salvas.' : '';
  const stale = failures.some((failure) => adminRefusal(failure.error) === 'stale');
  const other = failures.find((failure) => adminRefusal(failure.error) !== 'stale');
  const reasons = [stale ? staleMessage : null, other === undefined ? null : adminFailureMessage(other.error)].filter(
    (reason) => reason !== null,
  );
  return `Não foi possível salvar ${titles}.${others} ${reasons.join(' ')}`;
}

/**
 * «Acesso às aulas ao vivo» (M7): every class that has not ended, each a `fieldset` named by its
 * title and date, with its rule in force in words and a box per role, and one «Salvar» for all.
 * Saving sends one `PUT /admin/live-classes/{id}/roles` per class whose set changed, each with
 * the set this dialog showed (M3); there is no batch route. A class left with no box checked
 * opens to every active account, so the dialog asks first, naming those classes. When a class
 * fails, the others stay saved, the list is read again, and the dialog stays open naming what
 * failed; a class someone changed meanwhile (409 `stale.json`) shows its current set.
 */
export function LiveAccessDialog({ liveClasses, roles, refetchClasses, onDone, onCancel }: LiveAccessDialogProps) {
  const queryClient = useQueryClient();
  const firstRef = useRef<HTMLInputElement>(null);
  const noteId = useId();
  const [classes, setClasses] = useState<readonly AdminLiveClass[]>(() => byStart(liveClasses));
  const [sets, setSets] = useState<ReadonlyMap<string, ClassSets>>(() => setsOf(liveClasses));
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [failures, setFailures] = useState<readonly SaveFailure[]>([]);
  const [attempted, setAttempted] = useState(0);

  const edits = classes.filter((liveClass) => {
    const classSets = sets.get(liveClass.id);
    return classSets !== undefined && changed(classSets);
  });
  const opening = edits.filter((liveClass) => sets.get(liveClass.id)?.selected.size === 0);

  const save = async () => {
    setPending(true);
    setFailures([]);

    const results = await Promise.allSettled(
      edits.map(async (liveClass) => {
        const classSets = sets.get(liveClass.id);
        const change = { roleIds: toRoleIds(classSets?.selected ?? new Set()), expectedRoleIds: [...(classSets?.shown ?? [])] };
        return adminApi.setLiveClassRoles(liveClass.id, change);
      }),
    );

    void queryClient.invalidateQueries({ queryKey: adminKeys.liveClasses() });
    void queryClient.invalidateQueries({ queryKey: adminKeys.roles() });

    const failed: SaveFailure[] = [];
    const next = new Map(sets);

    edits.forEach((liveClass, index) => {
      const result = results[index];

      if (result?.status === 'fulfilled') {
        next.set(liveClass.id, { shown: result.value.roleIds, selected: new Set(result.value.roleIds) });
      } else {
        failed.push({ liveClass, error: result?.reason });
      }
    });

    if (failed.length === 0) {
      setPending(false);
      onDone(edits.length === 1 ? 'Acesso da aula salvo.' : 'Acesso das aulas salvo.');
      return;
    }

    // The list is read again: a class someone changed meanwhile shows its current set, and one
    // that ended leaves the dialog. The other failed classes keep their boxes, to save again.
    const current = await refetchClasses();

    if (current !== undefined) {
      for (const liveClass of current) {
        const failure = failed.find((candidate) => candidate.liveClass.id === liveClass.id);

        if (failure !== undefined && adminRefusal(failure.error) === 'stale') {
          next.set(liveClass.id, { shown: liveClass.roleIds, selected: new Set(liveClass.roleIds) });
        }
      }
      setClasses(byStart(current));
    }
    setSets(next);
    setAttempted(edits.length);
    setFailures(failed);
    setPending(false);
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) {
      return;
    }
    if (edits.length === 0) {
      onCancel();
      return;
    }
    if (opening.length > 0) {
      setConfirming(true);
      return;
    }
    void save();
  };

  return (
    <>
      <Dialog
        title="Acesso às aulas ao vivo"
        describedBy={noteId}
        size="md"
        onDismiss={onCancel}
        busy={pending}
        initialFocusRef={firstRef}
        onSubmit={handleSubmit}
        footer={
          <>
            <Button type="submit">{pending ? 'Salvando…' : 'Salvar'}</Button>
            <Button
              variant="secondary"
              onClick={() => {
                if (!pending) {
                  onCancel();
                }
              }}
            >
              Cancelar
            </Button>
          </>
        }
      >
        <div className="mt-2 flex flex-col gap-4">
          <p id={noteId} className="text-green-gray">
            Quem pode ver e entrar em cada aula. Sem cargos marcados, a aula fica aberta a todas as contas ativas.
          </p>
          {classes.length === 0 && <p>Nenhuma aula ao vivo agendada.</p>}
          {classes.map((liveClass, index) => {
            const classSets = sets.get(liveClass.id);
            const selected = classSets?.selected ?? new Set<string>();

            return (
              <ClassFieldset
                key={liveClass.id}
                liveClass={liveClass}
                roles={roles}
                selected={selected}
                firstRef={index === 0 ? firstRef : undefined}
                onChange={(roleId, checked) => {
                  setSets((current) => {
                    const next = new Map(current);
                    const before = current.get(liveClass.id) ?? { shown: liveClass.roleIds, selected: new Set(liveClass.roleIds) };
                    next.set(liveClass.id, { shown: before.shown, selected: toggled(before.selected, roleId, checked) });
                    return next;
                  });
                }}
              />
            );
          })}
          <RequestAlert error={failureText(failures, attempted)} />
        </div>
      </Dialog>
      {confirming && (
        <ConfirmDialog
          title={opening.length === 1 ? 'Abrir a aula a todas as contas ativas?' : 'Abrir as aulas a todas as contas ativas?'}
          message={`Sem cargos marcados, ${opening.length === 1 ? 'esta aula fica aberta' : 'estas aulas ficam abertas'} a todas as contas ativas: ${opening.map((liveClass) => liveClass.title).join(', ')}.`}
          confirmLabel="Salvar assim"
          pendingLabel="Salvando…"
          onConfirm={() => {
            setConfirming(false);
            void save();
          }}
          onCancel={() => {
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}

interface ClassFieldsetProps {
  readonly liveClass: AdminLiveClass;
  readonly roles: readonly AdminRole[];
  readonly selected: ReadonlySet<string>;
  readonly firstRef: Ref<HTMLInputElement> | undefined;
  readonly onChange: (roleId: string, checked: boolean) => void;
}

/**
 * One class: a filled group named by its title and date, its boxes, and under them its rule in
 * words as the boxes now say it, which describes the group.
 */
function ClassFieldset({ liveClass, roles, selected, firstRef, onChange }: ClassFieldsetProps) {
  const ruleId = useId();

  return (
    <fieldset aria-describedby={ruleId} className="flex min-w-0 flex-col gap-1 rounded-[1.375rem] bg-plant-black/32 px-4 pt-3 pb-3">
      <legend className="float-left w-full font-semibold wrap-break-word">{classLabel(liveClass)}</legend>
      <RoleCheckboxes
        legend="Cargos que dão acesso"
        legendHidden
        inline
        roles={roles}
        selected={selected}
        firstRef={firstRef}
        onChange={onChange}
        className="clear-both"
      />
      <p id={ruleId} className="text-sm text-green-gray">
        {ruleText(toRoleIds(selected), roles)}
      </p>
    </fieldset>
  );
}
