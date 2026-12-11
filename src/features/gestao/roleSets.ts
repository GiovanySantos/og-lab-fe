import type { AdminLiveClass, AdminRole } from './api/adminContract';

/** The classes that would be left with no role, and so open to every active account. */
export function classesGuardedBy(roleId: string, liveClasses: readonly AdminLiveClass[]): AdminLiveClass[] {
  return liveClasses.filter((liveClass) => liveClass.roleIds.length === 1 && liveClass.roleIds[0] === roleId);
}

/** One string per role set, whatever the ids' order, to tell two sets apart. */
export function roleSetKey(roleIds: Iterable<string>): string {
  return [...roleIds].sort().join(',');
}

/** A role set as the contract sends it: distinct ids in ascending order. */
export function toRoleIds(selected: ReadonlySet<string>): string[] {
  return [...selected].sort();
}

/** `selected` with `roleId` added or removed. */
export function toggled(selected: ReadonlySet<string>, roleId: string, checked: boolean): Set<string> {
  const next = new Set(selected);

  if (checked) {
    next.add(roleId);
  } else {
    next.delete(roleId);
  }
  return next;
}

/** The names of `roleIds` in the roles' own order; an id no role names is left out. */
export function roleNames(roleIds: readonly string[], roles: readonly AdminRole[]): string[] {
  return roles.filter((role) => roleIds.includes(role.id)).map((role) => role.name);
}

/** «Aberta a todas as contas ativas.» or «Só para: A, B.»: a live class's rule, always in words. */
export function ruleText(roleIds: readonly string[], roles: readonly AdminRole[]): string {
  return roleIds.length === 0 ? 'Aberta a todas as contas ativas.' : `Só para: ${roleNames(roleIds, roles).join(', ')}.`;
}

/** The classes an account with `roleIds` sees: those open to every active account and those of one of its roles. */
export function classesSeenWith(roleIds: readonly string[], liveClasses: readonly AdminLiveClass[]): AdminLiveClass[] {
  return liveClasses.filter((liveClass) => liveClass.roleIds.length === 0 || liveClass.roleIds.some((id) => roleIds.includes(id)));
}

/** The classes that name `roleId` among their roles. */
export function classesUsing(roleId: string, liveClasses: readonly AdminLiveClass[]): AdminLiveClass[] {
  return liveClasses.filter((liveClass) => liveClass.roleIds.includes(roleId));
}

/** Classes in the order they start. */
export function byStart(liveClasses: readonly AdminLiveClass[]): AdminLiveClass[] {
  return [...liveClasses].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
}
