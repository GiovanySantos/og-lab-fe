import accountAccessDefault from '../../contracts/access/v1/account-access.default.json';
import catalogDefault from '../../contracts/access/v1/catalog.default.json';
import rulesDefault from '../../contracts/access/v1/rules.default.json';
import {
  type AccessAction,
  type AccessCheck,
  type AccessOverride,
  type AccessRule,
  type AccountAccess,
  type Catalog,
  type Level,
  type LevelSource,
  type MyAccess,
  type RuleEntry,
  type Standing,
  accessActions,
  parseAccountAccess,
  parseCatalog,
  parseRules,
  seededFunctionIds,
} from '../features/access/accessContract';
import { hasExactKeys } from '../lib/json';
import { findMockAccount, isMockAdmin, mockRoles } from './mockDirectory';

/**
 * The access routes' rules over the mock directory, as og-lab-be applies them
 * (`contracts/access/v1/`, «Readings chosen»). Each operation returns a body or the name of the
 * contract's refusal. Development and tests only.
 */
export type AccessRefusal = 'invalidInput' | 'notFound' | 'self' | 'targetIsAdmin' | 'stale';

export type AccessOutcome<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly refusal: AccessRefusal };

interface MockAccountAccess {
  levelId: string;
  levelSource: LevelSource;
  progressionFrozen: boolean;
  xp: number;
  planId: string;
  standing: Standing;
  overrides: AccessOverride[];
}

interface State {
  catalog: Catalog;
  rules: RuleEntry[];
  accounts: Map<string, MockAccountAccess>;
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;
const maxAheadMs = 366 * 24 * 60 * 60 * 1000;
let created = 0;

const ok = <T>(value: T): AccessOutcome<T> => ({ ok: true, value });
const refuse = <T>(refusal: AccessRefusal): AccessOutcome<T> => ({ ok: false, refusal });

const members = { levelAndPlan: { minLevelId: 'novato', minPlanId: 'basic' }, roleIds: [] } as const;

/**
 * The rules the Comunidade migration seeds (`contracts/access/v1/`, readings chosen 3, 2026-12-23):
 * every member reads and writes in every tab, and Moderador removes messages. `rules.default.json`
 * predates that migration, so the mock adds them here.
 */
export const communitySeedRules: readonly RuleEntry[] = [
  { targetId: 'comunidade', action: 'view', rule: members },
  { targetId: 'comunidade', action: 'participate', rule: members },
  { targetId: 'comunidade', action: 'moderate', rule: { levelAndPlan: null, roleIds: [seededFunctionIds.moderador] } },
];

/** The rules in the order of reading 10: by target in catalogue order, then by action. */
function sortRules(catalog: Catalog, rules: readonly RuleEntry[]): RuleEntry[] {
  const order = (entry: RuleEntry) =>
    [...catalog.areas, ...catalog.pages].findIndex((target) => target.id === entry.targetId) * 10 + accessActions.indexOf(entry.action);

  return [...rules].sort((left, right) => order(left) - order(right));
}

function seed(): State {
  const ana = parseAccountAccess(accountAccessDefault.body);
  const { accountId, ...anaAccess } = ana;
  const catalog = parseCatalog(catalogDefault.body);

  return {
    catalog,
    rules: sortRules(catalog, [...parseRules(rulesDefault.body), ...communitySeedRules]),
    accounts: new Map([[accountId, { ...anaAccess, standing: { ...anaAccess.standing }, overrides: [...anaAccess.overrides] }]]),
  };
}

let state = seed();

/** Back to the fixtures' state (after each test, and when the dev worker starts). */
export function resetMockAccess(): void {
  state = seed();
}

function newAccountAccess(): MockAccountAccess {
  return {
    levelId: 'novato',
    levelSource: 'progression',
    progressionFrozen: false,
    xp: 0,
    planId: 'basic',
    standing: { state: 'ok', until: null, reason: null },
    overrides: [],
  };
}

/** An account's access, created at `novato` on `basic` the first time it is asked for. */
function accessOf(accountId: string): MockAccountAccess | null {
  if (findMockAccount(accountId) === undefined) {
    return null;
  }

  let access = state.accounts.get(accountId);

  if (access === undefined) {
    access = newAccountAccess();
    state.accounts.set(accountId, access);
  }
  return access;
}

/** Reading 4: an expired suspension or override counts as gone. */
function current(access: MockAccountAccess, now: number): MockAccountAccess {
  const suspensionOver = access.standing.state === 'suspended' && Date.parse(access.standing.until ?? '') <= now;

  return {
    ...access,
    standing: suspensionOver ? { state: 'ok', until: null, reason: null } : access.standing,
    overrides: access.overrides.filter((override) => override.expiresAt === null || Date.parse(override.expiresAt) > now),
  };
}

function view(accountId: string, access: MockAccountAccess, now = Date.now()): { readonly accountAccess: AccountAccess } {
  const { levelId, levelSource, progressionFrozen, xp, planId, standing, overrides } = current(access, now);

  return { accountAccess: { accountId, levelId, levelSource, progressionFrozen, xp, planId, standing, overrides } };
}

export function catalog(): Catalog {
  return state.catalog;
}

export function listRules(): { readonly rules: readonly RuleEntry[] } {
  return { rules: state.rules };
}

function isRuleTarget(targetId: string, action: string): action is AccessAction {
  const area = state.catalog.areas.find((candidate) => candidate.id === targetId);
  const page = state.catalog.pages.find((candidate) => candidate.id === targetId && candidate.gate === 'rules');
  const actions: readonly string[] = area?.actions ?? page?.actions ?? [];

  return actions.includes(action);
}

function functionRoleIds(): Set<string> {
  return new Set([
    ...Object.values(seededFunctionIds),
    ...mockRoles()
      .filter((role) => !role.isSystem)
      .map((role) => role.id),
  ]);
}

/** A rule body (README, «Inputs»): `null`, or a rule that allows someone. `undefined` when off-contract. */
export function readRule(value: unknown): AccessRule | null | undefined {
  if (value === null) {
    return null;
  }
  if (!hasExactKeys(value, ['levelAndPlan', 'roleIds'])) {
    return undefined;
  }

  const { levelAndPlan, roleIds } = value;
  const validRoleIds = functionRoleIds();

  if (!Array.isArray(roleIds) || roleIds.length > 50) {
    return undefined;
  }

  const ids = roleIds.filter((id): id is string => typeof id === 'string' && validRoleIds.has(id)).sort();

  if (ids.length !== roleIds.length || new Set(ids).size !== ids.length) {
    return undefined;
  }
  if (levelAndPlan === null) {
    return ids.length === 0 ? undefined : { levelAndPlan: null, roleIds: ids };
  }
  if (!hasExactKeys(levelAndPlan, ['minLevelId', 'minPlanId'])) {
    return undefined;
  }

  const { minLevelId, minPlanId } = levelAndPlan;
  const knownLevel = state.catalog.levels.some((level) => level.id === minLevelId);
  const knownPlan = state.catalog.plans.some((plan) => plan.id === minPlanId);

  return typeof minLevelId === 'string' && typeof minPlanId === 'string' && knownLevel && knownPlan
    ? { levelAndPlan: { minLevelId, minPlanId }, roleIds: ids }
    : undefined;
}

function sameRule(left: AccessRule | null, right: AccessRule | null): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function ruleFor(targetId: string, action: AccessAction): AccessRule | null {
  return state.rules.find((entry) => entry.targetId === targetId && entry.action === action)?.rule ?? null;
}

export function setRule(targetId: string, action: string, rule: AccessRule | null, expected: AccessRule | null): AccessOutcome<RuleEntry> {
  if (!isRuleTarget(targetId, action)) {
    return refuse('notFound');
  }
  if (!sameRule(ruleFor(targetId, action), expected)) {
    return refuse('stale');
  }

  state.rules = state.rules.filter((entry) => !(entry.targetId === targetId && entry.action === action));
  if (rule !== null) {
    state.rules = sortRules(state.catalog, [...state.rules, { targetId, action, rule }]);
  }
  return ok({ targetId, action, rule });
}

export function setLevels(levels: readonly { id: string; minXp: number }[], expected: readonly { id: string; minXp: number }[]): AccessOutcome<{ readonly levels: readonly Level[] }> {
  const ids = state.catalog.levels.map((level) => level.id);
  const valid = (list: readonly { id: string; minXp: number }[]) =>
    list.length === ids.length &&
    list.every(
      (item, index) =>
        item.id === ids[index] &&
        Number.isInteger(item.minXp) &&
        item.minXp <= 10_000_000 &&
        (index === 0 ? item.minXp === 0 : item.minXp > (list[index - 1]?.minXp ?? 0)),
    );

  if (!valid(levels) || !valid(expected)) {
    return refuse('invalidInput');
  }
  if (state.catalog.levels.some((level, index) => level.minXp !== expected[index]?.minXp)) {
    return refuse('stale');
  }
  state.catalog = {
    ...state.catalog,
    levels: state.catalog.levels.map((level, index) => ({ ...level, minXp: levels[index]?.minXp ?? level.minXp })),
  };
  // Reading 7: lowering a threshold promotes at once; raising one demotes no one.
  for (const access of state.accounts.values()) {
    promote(access);
  }
  return ok({ levels: state.catalog.levels });
}

function rankOf(list: readonly { id: string; rank: number }[], id: string): number {
  return list.find((item) => item.id === id)?.rank ?? 0;
}

/** Reading 6: up to the highest level the XP reaches, never down, never while frozen. */
function promote(access: MockAccountAccess): void {
  if (access.progressionFrozen) {
    return;
  }

  const reached = state.catalog.levels.filter((level) => level.minXp <= access.xp).at(-1);

  if (reached !== undefined && reached.rank > rankOf(state.catalog.levels, access.levelId)) {
    access.levelId = reached.id;
    access.levelSource = 'progression';
  }
}

export function getAccountAccess(accountId: string): AccessOutcome<{ readonly accountAccess: AccountAccess }> {
  const access = accessOf(accountId);
  return access === null ? refuse('notFound') : ok(view(accountId, access));
}

type AccountWrite = (access: MockAccountAccess, now: number) => AccessRefusal | null;

function writeAccount(accountId: string, write: AccountWrite): AccessOutcome<{ readonly accountAccess: AccountAccess }> {
  const access = accessOf(accountId);
  const now = Date.now();

  if (access === null) {
    return refuse('notFound');
  }

  const refusal = write(access, now);
  return refusal === null ? ok(view(accountId, access, now)) : refuse(refusal);
}

export function setLevel(accountId: string, levelId: string, expected: string) {
  const levels = state.catalog.levels.map((level) => level.id);

  if (!levels.includes(levelId) || !levels.includes(expected)) {
    return refuse<{ readonly accountAccess: AccountAccess }>('invalidInput');
  }
  return writeAccount(accountId, (access) => {
    if (access.levelId !== expected) {
      return 'stale';
    }
    if (access.levelId !== levelId) {
      access.levelId = levelId;
      access.levelSource = 'admin';
    }
    return null;
  });
}

export function setPlan(accountId: string, planId: string, expected: string) {
  const plans = state.catalog.plans.map((plan) => plan.id);

  if (!plans.includes(planId) || !plans.includes(expected)) {
    return refuse<{ readonly accountAccess: AccountAccess }>('invalidInput');
  }
  return writeAccount(accountId, (access) => {
    if (access.planId !== expected) {
      return 'stale';
    }
    access.planId = planId;
    return null;
  });
}

export function setProgression(accountId: string, frozen: boolean, expected: boolean) {
  return writeAccount(accountId, (access) => {
    if (access.progressionFrozen !== expected) {
      return 'stale';
    }
    access.progressionFrozen = frozen;
    promote(access);
    return null;
  });
}

export function adjustXp(accountId: string, delta: number, reason: unknown) {
  if (!Number.isInteger(delta) || delta === 0 || Math.abs(delta) > 1_000_000 || !isReason(reason)) {
    return refuse<{ readonly accountAccess: AccountAccess }>('invalidInput');
  }
  return writeAccount(accountId, (access) => {
    access.xp = Math.max(0, access.xp + delta);
    promote(access);
    return null;
  });
}

function isReason(reason: unknown): reason is string {
  return typeof reason === 'string' && reason === reason.normalize('NFC').trim() && reason.length >= 1 && reason.length <= 500;
}

function isFutureInstant(value: unknown, now: number): value is string {
  return typeof value === 'string' && utcInstant.test(value) && Date.parse(value) > now && Date.parse(value) - now <= maxAheadMs;
}

/** Reading 5: never the signed-in account, never another admin. */
function targetRefusal(actorId: string, accountId: string): AccessRefusal | null {
  const account = findMockAccount(accountId);

  if (account === undefined) {
    return 'notFound';
  }
  if (accountId === actorId) {
    return 'self';
  }
  return isMockAdmin(account) ? 'targetIsAdmin' : null;
}

/** A standing body (README, «Inputs»), or `null` when off-contract. */
function readStanding(wanted: unknown, until: unknown, reason: unknown, now: number): Standing | null {
  if (wanted === 'ok' && until === null && reason === null) {
    return { state: 'ok', until: null, reason: null };
  }
  if (wanted === 'banned' && until === null && isReason(reason)) {
    return { state: 'banned', until: null, reason };
  }
  return wanted === 'suspended' && isFutureInstant(until, now) && isReason(reason) ? { state: 'suspended', until, reason } : null;
}

export function setStanding(actorId: string, accountId: string, standing: { state: unknown; until: unknown; reason: unknown }, expected: unknown) {
  const wanted = readStanding(standing.state, standing.until, standing.reason, Date.now());

  if (wanted === null || (expected !== 'ok' && expected !== 'suspended' && expected !== 'banned')) {
    return refuse<{ readonly accountAccess: AccountAccess }>('invalidInput');
  }

  const refusal = targetRefusal(actorId, accountId);

  if (refusal !== null) {
    return refuse<{ readonly accountAccess: AccountAccess }>(refusal);
  }
  return writeAccount(accountId, (access, at) => {
    if (current(access, at).standing.state !== expected) {
      return 'stale';
    }
    access.standing = wanted;
    return null;
  });
}

export function addOverride(actorId: string, accountId: string, data: { targetId: unknown; action: unknown; effect: unknown; reason: unknown; expiresAt: unknown }) {
  const { targetId, action, effect, reason, expiresAt } = data;
  const now = Date.now();

  if (
    typeof targetId !== 'string' ||
    typeof action !== 'string' ||
    (effect !== 'allow' && effect !== 'deny') ||
    !isReason(reason) ||
    !(expiresAt === null || isFutureInstant(expiresAt, now))
  ) {
    return refuse<{ readonly accountAccess: AccountAccess }>('invalidInput');
  }
  if (!isRuleTarget(targetId, action)) {
    return refuse<{ readonly accountAccess: AccountAccess }>('notFound');
  }

  const refusal = targetRefusal(actorId, accountId);

  if (refusal !== null) {
    return refuse<{ readonly accountAccess: AccountAccess }>(refusal);
  }
  return writeAccount(accountId, (access, at) => {
    created += 1;
    access.overrides = [
      ...access.overrides,
      {
        id: `5b7d9f1a-3c5e-4a7b-9d1f-${String(created).padStart(12, '0')}`,
        targetId,
        action,
        effect,
        reason,
        expiresAt,
        createdAt: new Date(at).toISOString(),
      },
    ];
    return null;
  });
}

export function removeOverride(accountId: string, overrideId: string) {
  if (!uuid.test(overrideId)) {
    return refuse<{ readonly accountAccess: AccountAccess }>('invalidInput');
  }
  return writeAccount(accountId, (access) => {
    if (!access.overrides.some((override) => override.id === overrideId)) {
      return 'notFound';
    }
    access.overrides = access.overrides.filter((override) => override.id !== overrideId);
    return null;
  });
}

function roleIdsOf(accountId: string): readonly string[] {
  return findMockAccount(accountId)?.roleIds ?? [];
}

function ruleAllows(rule: AccessRule, access: MockAccountAccess, roleIds: readonly string[]): boolean {
  const { levelAndPlan } = rule;
  const byLevelAndPlan =
    levelAndPlan !== null &&
    rankOf(state.catalog.levels, access.levelId) >= rankOf(state.catalog.levels, levelAndPlan.minLevelId) &&
    rankOf(state.catalog.plans, access.planId) >= rankOf(state.catalog.plans, levelAndPlan.minPlanId);

  return byLevelAndPlan || rule.roleIds.some((id) => roleIds.includes(id));
}

/** Reading 1, for a `rules` page or an area. */
export function decide(accountId: string, targetId: string, action: AccessAction, now = Date.now()): AccessCheck {
  const account = findMockAccount(accountId);
  const stored = accessOf(accountId);

  if (account !== undefined && isMockAdmin(account)) {
    return { allowed: true, layer: 'admin', ruleTargetId: null };
  }
  if (account === undefined || stored === null || account.status !== 'active') {
    return { allowed: false, layer: 'inactive', ruleTargetId: null };
  }

  const access = current(stored, now);

  if (access.standing.state !== 'ok') {
    return { allowed: false, layer: 'standing', ruleTargetId: null };
  }

  const areaId = state.catalog.pages.find((page) => page.id === targetId)?.areaId ?? targetId;
  const targets = targetId === areaId ? [targetId] : [targetId, areaId];
  const matching = access.overrides.filter((override) => targets.includes(override.targetId) && override.action === action);
  const deny = matching.find((override) => override.effect === 'deny');
  const allow = matching.find((override) => override.effect === 'allow');

  if (deny !== undefined) {
    return { allowed: false, layer: 'override-deny', ruleTargetId: deny.targetId };
  }
  if (allow !== undefined) {
    return { allowed: true, layer: 'override-allow', ruleTargetId: allow.targetId };
  }

  const pageRule = targetId === areaId ? null : ruleFor(targetId, action);

  if (pageRule !== null) {
    return { allowed: ruleAllows(pageRule, access, roleIdsOf(accountId)), layer: 'page-rule', ruleTargetId: targetId };
  }

  const areaRule = ruleFor(areaId, action);

  return areaRule === null
    ? { allowed: false, layer: 'no-rule', ruleTargetId: null }
    : { allowed: ruleAllows(areaRule, access, roleIdsOf(accountId)), layer: 'area-rule', ruleTargetId: areaId };
}

export function check(accountId: string, targetId: string, action: string): AccessOutcome<{ readonly check: AccessCheck }> {
  if (findMockAccount(accountId) === undefined || !isRuleTarget(targetId, action)) {
    return refuse('notFound');
  }
  return ok({ check: decide(accountId, targetId, action) });
}

/** `GET /access/me`: every page the account may open, with its actions (README, «Bodies»). */
export function myAccess(accountId: string): { readonly access: MyAccess } {
  const account = findMockAccount(accountId);
  const access = accessOf(accountId) ?? newAccountAccess();
  const isAdmin = account !== undefined && isMockAdmin(account);
  const pages = state.catalog.pages
    .map((page) => {
      if (page.gate === 'rules') {
        return { id: page.id, actions: page.actions.filter((action) => decide(accountId, page.id, action).allowed) };
      }
      return { id: page.id, actions: page.gate !== 'admin' || isAdmin ? (['view'] as const) : [] };
    })
    .filter((page) => page.actions.length > 0);

  return { access: { isAdmin, levelId: access.levelId, planId: access.planId, pages } };
}
