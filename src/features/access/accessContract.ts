import { hasExactKeys } from '../../lib/json';

/** Access contract v1: fixtures and readings in `contracts/access/v1/`. */

export const accessActions = ['view', 'participate', 'create-content', 'create-space', 'moderate'] as const;
export type AccessAction = (typeof accessActions)[number];

export const pageGates = ['public', 'signed-in', 'admin', 'rules'] as const;
export type PageGate = (typeof pageGates)[number];

export const decisionLayers = [
  'admin',
  'inactive',
  'standing',
  'override-deny',
  'override-allow',
  'page-rule',
  'area-rule',
  'no-rule',
] as const;
export type DecisionLayer = (typeof decisionLayers)[number];

export type StandingState = 'ok' | 'suspended' | 'banned';
export type OverrideEffect = 'allow' | 'deny';
export type LevelSource = 'progression' | 'admin';

/** The seven functions seeded with fixed ids (README, «The model»); Professor since 2026-12-28. */
export const seededFunctionIds = {
  mestre: '00000000-0000-4000-8000-000000000301',
  moderador: '00000000-0000-4000-8000-000000000302',
  coop: '00000000-0000-4000-8000-000000000303',
  parceiroOgLab: '00000000-0000-4000-8000-000000000304',
  empreendedor: '00000000-0000-4000-8000-000000000305',
  criadorDeConteudo: '00000000-0000-4000-8000-000000000306',
  professor: '00000000-0000-4000-8000-000000000307',
} as const;

export interface PageAccess {
  readonly id: string;
  readonly actions: readonly AccessAction[];
}

export interface MyAccess {
  readonly isAdmin: boolean;
  readonly levelId: string;
  readonly planId: string;
  readonly pages: readonly PageAccess[];
}

export interface CatalogArea {
  readonly id: string;
  readonly name: string;
  readonly actions: readonly AccessAction[];
}

export interface CatalogPage {
  readonly id: string;
  readonly areaId: string | null;
  readonly name: string;
  readonly gate: PageGate;
  readonly actions: readonly AccessAction[];
}

export interface Level {
  readonly id: string;
  readonly name: string;
  readonly rank: number;
  readonly minXp: number;
}

export interface Plan {
  readonly id: string;
  readonly name: string;
  readonly rank: number;
}

export interface Catalog {
  readonly areas: readonly CatalogArea[];
  readonly pages: readonly CatalogPage[];
  readonly levels: readonly Level[];
  readonly plans: readonly Plan[];
}

export interface LevelAndPlan {
  readonly minLevelId: string;
  readonly minPlanId: string;
}

export interface AccessRule {
  readonly levelAndPlan: LevelAndPlan | null;
  readonly roleIds: readonly string[];
}

export interface RuleEntry {
  readonly targetId: string;
  readonly action: AccessAction;
  readonly rule: AccessRule | null;
}

export interface AccessCheck {
  readonly allowed: boolean;
  readonly layer: DecisionLayer;
  readonly ruleTargetId: string | null;
}

export interface Standing {
  readonly state: StandingState;
  readonly until: string | null;
  readonly reason: string | null;
}

export interface AccessOverride {
  readonly id: string;
  readonly targetId: string;
  readonly action: AccessAction;
  readonly effect: OverrideEffect;
  readonly reason: string;
  readonly expiresAt: string | null;
  readonly createdAt: string;
}

export interface AccountAccess {
  readonly accountId: string;
  readonly levelId: string;
  readonly levelSource: LevelSource;
  readonly progressionFrozen: boolean;
  readonly xp: number;
  readonly planId: string;
  readonly standing: Standing;
  readonly overrides: readonly AccessOverride[];
}

export class AccessContractError extends Error {
  override readonly name = 'AccessContractError';
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const slug = '[a-z]+(?:-[a-z]+)*';
const catalogId = new RegExp(`^${slug}(?:\\.${slug})?$`);
// `toISOString()`'s form, as admin v1's instants.
const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export function parseMyAccess(data: unknown): MyAccess {
  const access = exact(exact(data, ['access'], 'body')['access'], ['isAdmin', 'levelId', 'planId', 'pages'], 'access');

  return {
    isAdmin: bool(access['isAdmin'], 'access.isAdmin'),
    levelId: catalogIdOf(access['levelId'], 'access.levelId'),
    planId: catalogIdOf(access['planId'], 'access.planId'),
    pages: list(access['pages'], 'access.pages', (value, path) => {
      const page = exact(value, ['id', 'actions'], path);
      return { id: catalogIdOf(page['id'], `${path}.id`), actions: actionSet(page['actions'], `${path}.actions`) };
    }),
  };
}

export function parseCatalog(data: unknown): Catalog {
  const body = exact(data, ['areas', 'pages', 'levels', 'plans'], 'body');

  return {
    areas: list(body['areas'], 'areas', (value, path) => {
      const area = exact(value, ['id', 'name', 'actions'], path);
      return {
        id: catalogIdOf(area['id'], `${path}.id`),
        name: text(area['name'], `${path}.name`),
        actions: actionSet(area['actions'], `${path}.actions`),
      };
    }),
    pages: list(body['pages'], 'pages', (value, path) => {
      const page = exact(value, ['id', 'areaId', 'name', 'gate', 'actions'], path);
      return {
        id: catalogIdOf(page['id'], `${path}.id`),
        areaId: page['areaId'] === null ? null : catalogIdOf(page['areaId'], `${path}.areaId`),
        name: text(page['name'], `${path}.name`),
        gate: oneOf(page['gate'], pageGates, `${path}.gate`),
        actions: actionSet(page['actions'], `${path}.actions`),
      };
    }),
    levels: parseLevelList(body['levels'], 'levels'),
    plans: list(body['plans'], 'plans', (value, path) => {
      const plan = exact(value, ['id', 'name', 'rank'], path);
      return {
        id: catalogIdOf(plan['id'], `${path}.id`),
        name: text(plan['name'], `${path}.name`),
        rank: wholeNumber(plan['rank'], `${path}.rank`, 1),
      };
    }),
  };
}

export function parseRules(data: unknown): readonly RuleEntry[] {
  return list(exact(data, ['rules'], 'body')['rules'], 'rules', (value, path) => {
    const entry = parseRuleEntry(value, path);

    if (entry.rule === null) {
      throw new AccessContractError(`${path}.rule: the list holds only targets that have a rule`);
    }
    return entry;
  });
}

export function parseRuleBody(data: unknown): RuleEntry {
  return parseRuleEntry(data, 'body');
}

export function parseLevels(data: unknown): readonly Level[] {
  return parseLevelList(exact(data, ['levels'], 'body')['levels'], 'levels');
}

export function parseCheck(data: unknown): AccessCheck {
  const check = exact(exact(data, ['check'], 'body')['check'], ['allowed', 'layer', 'ruleTargetId'], 'check');

  return {
    allowed: bool(check['allowed'], 'check.allowed'),
    layer: oneOf(check['layer'], decisionLayers, 'check.layer'),
    ruleTargetId: check['ruleTargetId'] === null ? null : catalogIdOf(check['ruleTargetId'], 'check.ruleTargetId'),
  };
}

export function parseAccountAccess(data: unknown): AccountAccess {
  const path = 'accountAccess';
  const access = exact(
    exact(data, [path], 'body')[path],
    ['accountId', 'levelId', 'levelSource', 'progressionFrozen', 'xp', 'planId', 'standing', 'overrides'],
    path,
  );

  return {
    accountId: id(access['accountId'], `${path}.accountId`),
    levelId: catalogIdOf(access['levelId'], `${path}.levelId`),
    levelSource: oneOf(access['levelSource'], ['progression', 'admin'] as const, `${path}.levelSource`),
    progressionFrozen: bool(access['progressionFrozen'], `${path}.progressionFrozen`),
    xp: wholeNumber(access['xp'], `${path}.xp`, 0),
    planId: catalogIdOf(access['planId'], `${path}.planId`),
    standing: parseStanding(access['standing'], `${path}.standing`),
    overrides: list(access['overrides'], `${path}.overrides`, parseOverride),
  };
}

function parseRuleEntry(value: unknown, path: string): RuleEntry {
  const entry = exact(value, ['targetId', 'action', 'rule'], path);

  return {
    targetId: catalogIdOf(entry['targetId'], `${path}.targetId`),
    action: oneOf(entry['action'], accessActions, `${path}.action`),
    rule: entry['rule'] === null ? null : parseRule(entry['rule'], `${path}.rule`),
  };
}

function parseRule(value: unknown, path: string): AccessRule {
  const rule = exact(value, ['levelAndPlan', 'roleIds'], path);
  const levelAndPlan = rule['levelAndPlan'] === null ? null : parseLevelAndPlan(rule['levelAndPlan'], `${path}.levelAndPlan`);
  const roleIds = idSet(rule['roleIds'], `${path}.roleIds`);

  if (levelAndPlan === null && roleIds.length === 0) {
    throw new AccessContractError(`${path}: a rule allows someone; a removed rule is null`);
  }
  return { levelAndPlan, roleIds };
}

function parseLevelAndPlan(value: unknown, path: string): LevelAndPlan {
  const levelAndPlan = exact(value, ['minLevelId', 'minPlanId'], path);

  return {
    minLevelId: catalogIdOf(levelAndPlan['minLevelId'], `${path}.minLevelId`),
    minPlanId: catalogIdOf(levelAndPlan['minPlanId'], `${path}.minPlanId`),
  };
}

function parseLevelList(value: unknown, path: string): readonly Level[] {
  return list(value, path, (item, itemPath) => {
    const level = exact(item, ['id', 'name', 'rank', 'minXp'], itemPath);
    return {
      id: catalogIdOf(level['id'], `${itemPath}.id`),
      name: text(level['name'], `${itemPath}.name`),
      rank: wholeNumber(level['rank'], `${itemPath}.rank`, 1),
      minXp: wholeNumber(level['minXp'], `${itemPath}.minXp`, 0),
    };
  });
}

function parseStanding(value: unknown, path: string): Standing {
  const standing = exact(value, ['state', 'until', 'reason'], path);
  const state = oneOf(standing['state'], ['ok', 'suspended', 'banned'] as const, `${path}.state`);
  const until = standing['until'] === null ? null : instant(standing['until'], `${path}.until`);
  const reason = standing['reason'] === null ? null : text(standing['reason'], `${path}.reason`);

  // `until` only for a suspension, a reason for a suspension or a ban (README, «Inputs»).
  if ((until === null) === (state === 'suspended') || (reason === null) !== (state === 'ok')) {
    throw new AccessContractError(`${path}: until and reason do not fit the state`);
  }
  return { state, until, reason };
}

function parseOverride(value: unknown, path: string): AccessOverride {
  const override = exact(value, ['id', 'targetId', 'action', 'effect', 'reason', 'expiresAt', 'createdAt'], path);

  return {
    id: id(override['id'], `${path}.id`),
    targetId: catalogIdOf(override['targetId'], `${path}.targetId`),
    action: oneOf(override['action'], accessActions, `${path}.action`),
    effect: oneOf(override['effect'], ['allow', 'deny'] as const, `${path}.effect`),
    reason: text(override['reason'], `${path}.reason`),
    expiresAt: override['expiresAt'] === null ? null : instant(override['expiresAt'], `${path}.expiresAt`),
    createdAt: instant(override['createdAt'], `${path}.createdAt`),
  };
}

function exact(value: unknown, keys: readonly string[], path: string): Readonly<Record<string, unknown>> {
  if (!hasExactKeys(value, keys)) {
    throw new AccessContractError(`${path}: expected exactly ${keys.join(', ')}`);
  }
  return value;
}

function list<T>(value: unknown, path: string, parse: (item: unknown, path: string) => T): readonly T[] {
  if (!Array.isArray(value)) {
    throw new AccessContractError(`${path}: expected a list`);
  }
  return value.map((item: unknown, index) => parse(item, `${path}[${String(index)}]`));
}

function text(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new AccessContractError(`${path}: expected a non-empty string`);
  }
  return value;
}

function catalogIdOf(value: unknown, path: string): string {
  const candidate = text(value, path);

  if (candidate.length > 80 || !catalogId.test(candidate)) {
    throw new AccessContractError(`${path}: expected a catalogue id`);
  }
  return candidate;
}

function id(value: unknown, path: string): string {
  const candidate = text(value, path);

  if (!uuid.test(candidate)) {
    throw new AccessContractError(`${path}: expected a lower-case UUID`);
  }
  return candidate;
}

function idSet(value: unknown, path: string): readonly string[] {
  const ids = list(value, path, id);

  if (new Set(ids).size !== ids.length) {
    throw new AccessContractError(`${path}: expected distinct ids`);
  }
  return ids;
}

function instant(value: unknown, path: string): string {
  const candidate = text(value, path);

  if (!utcInstant.test(candidate) || Number.isNaN(Date.parse(candidate))) {
    throw new AccessContractError(`${path}: expected a UTC instant`);
  }
  return candidate;
}

function oneOf<const T extends string>(value: unknown, allowed: readonly T[], path: string): T {
  const match = allowed.find((candidate) => candidate === value);

  if (match === undefined) {
    throw new AccessContractError(`${path}: expected one of ${allowed.join(', ')}`);
  }
  return match;
}

function actionSet(value: unknown, path: string): readonly AccessAction[] {
  const actions = list(value, path, (item, itemPath) => oneOf(item, accessActions, itemPath));

  if (new Set(actions).size !== actions.length || actions.length === 0) {
    throw new AccessContractError(`${path}: expected distinct actions, at least one`);
  }
  return actions;
}

function bool(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') {
    throw new AccessContractError(`${path}: expected a boolean`);
  }
  return value;
}

function wholeNumber(value: unknown, path: string, min: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min) {
    throw new AccessContractError(`${path}: expected a whole number from ${String(min)}`);
  }
  return value;
}
