import { getResponse } from 'msw';
import { describe, expect, it } from 'vitest';

import accountAccessDefault from '../../contracts/access/v1/account-access.default.json';
import catalogDefault from '../../contracts/access/v1/catalog.default.json';
import forbidden from '../../contracts/access/v1/forbidden.json';
import invalidInput from '../../contracts/access/v1/invalid-input.json';
import meDefault from '../../contracts/access/v1/me.default.json';
import notFound from '../../contracts/access/v1/not-found.json';
import rulesDefault from '../../contracts/access/v1/rules.default.json';
import self from '../../contracts/access/v1/self.json';
import stale from '../../contracts/access/v1/stale.json';
import targetIsAdmin from '../../contracts/access/v1/target-is-admin.json';
import unavailable from '../../contracts/access/v1/unavailable.json';
import unauthorized from '../../contracts/auth/v1/unauthorized.json';
import {
  parseAccountAccess,
  parseCatalog,
  parseCheck,
  parseLevels,
  parseMyAccess,
  parseRuleBody,
  parseRules,
  seededFunctionIds,
} from '../features/access/accessContract';
import { adminRoleId } from '../features/gestao/api/adminContract';
import { type AccessScenario, accessHandlers, accessPaths } from './accessHandlers';
import { communitySeedRules } from './accessStore';
import { anaId, brunoId, findMockAccount } from './mockDirectory';
import { issueMockSession } from './sessionHandlers';

const carlaId = '9d4a6b12-7e3c-4f5a-8b9e-1c2d3e4f5a6b';
const danielId = '1e2f3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a5b';
const anaOverrideId = accountAccessDefault.body.accountAccess.overrides[0]?.id ?? '';
const inAWeek = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

function adminToken(): string {
  const bruno = findMockAccount(brunoId);
  if (bruno !== undefined) {
    bruno.mustChangePassword = false;
  }
  return issueMockSession(brunoId);
}

function request(method: string, path: string, token: string | null, body?: unknown): Request {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== null) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return new Request(new URL(path, window.location.origin), { method, headers, body: body === undefined ? null : JSON.stringify(body) });
}

async function answer(sent: Request, access: AccessScenario = 'default') {
  const response = await getResponse(accessHandlers({ access }), sent);

  if (response === undefined) {
    throw new Error(`No handler answered ${sent.method} ${sent.url}`);
  }
  return response;
}

async function json(sent: Request, status = 200): Promise<unknown> {
  const response = await answer(sent);

  expect(response.status).toBe(status);
  expect(response.headers.get('Cache-Control')).toBe('no-store');
  return response.json();
}

async function expectFixture(sent: Request, fixture: { readonly status: number; readonly body: unknown }, access: AccessScenario = 'default') {
  const response = await answer(sent, access);

  expect(response.status).toBe(fixture.status);
  await expect(response.json()).resolves.toEqual(fixture.body);
}

const account = (id: string, suffix = '') => `${accessPaths.accounts}/${id}${suffix}`;

describe('the access mocks', () => {
  it('answers the signed-in person’s own access as the fixture, and an admin’s with «Gestão»', async () => {
    const mine = parseMyAccess(await json(request('GET', accessPaths.me, issueMockSession(anaId))));
    const admins = parseMyAccess(await json(request('GET', accessPaths.me, adminToken())));

    expect(mine).toEqual(meDefault.body.access);
    expect(admins.isAdmin).toBe(true);
    expect(admins.pages.map((page) => page.id)).toEqual(catalogDefault.body.pages.map((page) => page.id));
  });

  it('runs the backend’s first checks: no token, a non-admin, and the error and forbidden scenarios', async () => {
    await expectFixture(request('GET', accessPaths.me, null), unauthorized);
    await expectFixture(request('GET', accessPaths.catalog, issueMockSession(anaId)), forbidden);
    await expectFixture(request('GET', accessPaths.catalog, adminToken()), forbidden, 'forbidden');
    await expectFixture(request('GET', accessPaths.me, adminToken()), unavailable, 'error');
  });

  it('reads the catalogue and the rules as the fixtures', async () => {
    const token = adminToken();

    expect(parseCatalog(await json(request('GET', accessPaths.catalog, token)))).toEqual(catalogDefault.body);
    const rules = parseRules(await json(request('GET', accessPaths.rules, token)));

    // `rules.default.json` predates Comunidade: the mock adds its migration's rules, in catalogue order.
    expect(rules.filter((entry) => entry.targetId !== 'comunidade')).toEqual(rulesDefault.body.rules);
    expect(rules.filter((entry) => entry.targetId === 'comunidade')).toEqual(communitySeedRules);
    expect(rules.findIndex((entry) => entry.targetId === 'comunidade') + communitySeedRules.length).toBe(
      rules.findIndex((entry) => entry.targetId === 'parceiros'),
    );
  });

  it('writes a rule in catalogue order, refuses a stale one, and removes it', async () => {
    const token = adminToken();
    const rule = { levelAndPlan: { minLevelId: 'aluno', minPlanId: 'intermediate' }, roleIds: [seededFunctionIds.moderador] };
    const path = `${accessPaths.rules}/diarios/participate`;
    // Diários opens to the basic plan by default (docs/specs/diaries.md, «Access»).
    const seeded = { levelAndPlan: { minLevelId: 'novato', minPlanId: 'basic' }, roleIds: [] };

    expect(parseRuleBody(await json(request('PUT', path, token, { rule, expectedRule: seeded })))).toEqual({ targetId: 'diarios', action: 'participate', rule });
    await expectFixture(request('PUT', path, token, { rule: null, expectedRule: seeded }), stale);

    const rules = parseRules(await json(request('GET', accessPaths.rules, token)));
    expect(rules.map((entry) => `${entry.targetId}.${entry.action}`)).toEqual([
      'inicio.view',
      'academia.view',
      'academia.create-content',
      'academia.moderate',
      'discussoes.view',
      'discussoes.participate',
      'discussoes.create-space',
      'discussoes.moderate',
      'diarios.view',
      'diarios.participate',
      'diarios.create-space',
      'comunidade.view',
      'comunidade.participate',
      'comunidade.moderate',
      'parceiros.view',
      'parceiros.moderate',
      'parceiros.oficiais.create-space',
      'parceiros.empreendedores.create-space',
      'parceiros.criadores.create-space',
      'discussoes.breeders.view',
      'discussoes.breeders.participate',
      'discussoes.breeders.create-space',
    ]);

    expect(parseRuleBody(await json(request('PUT', path, token, { rule: null, expectedRule: rule })))).toEqual({ targetId: 'diarios', action: 'participate', rule: null });
  });

  it.each([
    ['a rule that allows no one', { rule: { levelAndPlan: null, roleIds: [] }, expectedRule: null }],
    ['the admin role in a rule', { rule: { levelAndPlan: null, roleIds: [adminRoleId] }, expectedRule: null }],
    ['an unknown level', { rule: { levelAndPlan: { minLevelId: 'mestre', minPlanId: 'basic' }, roleIds: [] }, expectedRule: null }],
    ['a missing key', { rule: null }],
  ])('refuses %s', async (_case, sent) => {
    await expectFixture(request('PUT', `${accessPaths.rules}/diarios/view`, adminToken(), sent), invalidInput);
  });

  it('saves a «create-space» rule for Diários, which has no «moderate» rule by default', async () => {
    const token = adminToken();
    const seeded = { levelAndPlan: { minLevelId: 'novato', minPlanId: 'basic' }, roleIds: [] };
    const raised = { levelAndPlan: { minLevelId: 'aluno', minPlanId: 'basic' }, roleIds: [] };
    const rules = parseRules(await json(request('GET', accessPaths.rules, token)));

    expect(rules.filter((entry) => entry.targetId === 'diarios')).toEqual([
      { targetId: 'diarios', action: 'view', rule: seeded },
      { targetId: 'diarios', action: 'participate', rule: seeded },
      { targetId: 'diarios', action: 'create-space', rule: seeded },
    ]);
    expect(
      parseRuleBody(await json(request('PUT', `${accessPaths.rules}/diarios/create-space`, token, { rule: raised, expectedRule: seeded }))),
    ).toEqual({ targetId: 'diarios', action: 'create-space', rule: raised });
  });

  it('answers 404 for a target or action the catalogue does not have', async () => {
    const token = adminToken();
    const sent = { rule: null, expectedRule: null };

    await expectFixture(request('PUT', `${accessPaths.rules}/entrar/view`, token, sent), notFound);
    await expectFixture(request('PUT', `${accessPaths.rules}/biblioteca/moderate`, token, sent), notFound);
  });

  it('decides by the readings’ order: area rule, page rule, override, then no rule', async () => {
    const token = adminToken();
    const check = async (targetId: string, action: string, accountId = anaId) =>
      parseCheck(await json(request('GET', `${accessPaths.check}?accountId=${accountId}&targetId=${targetId}&action=${action}`, token)));

    expect(await check('academia.aula-ao-vivo', 'view')).toEqual({ allowed: true, layer: 'area-rule', ruleTargetId: 'academia' });
    expect(await check('diarios', 'view')).toEqual({ allowed: true, layer: 'override-allow', ruleTargetId: 'diarios' });
    expect(await check('biblioteca', 'view')).toEqual({ allowed: false, layer: 'no-rule', ruleTargetId: null });
    expect(await check('comunidade.boteco', 'participate')).toEqual({ allowed: true, layer: 'area-rule', ruleTargetId: 'comunidade' });
    expect(await check('comunidade.boteco', 'moderate')).toEqual({ allowed: false, layer: 'area-rule', ruleTargetId: 'comunidade' });
    expect(await check('discussoes.duvidas', 'view')).toEqual({ allowed: true, layer: 'area-rule', ruleTargetId: 'discussoes' });
    expect(await check('discussoes.breeders', 'view')).toEqual({ allowed: false, layer: 'page-rule', ruleTargetId: 'discussoes.breeders' });
    expect(await check('parceiros.oficiais', 'view')).toEqual({ allowed: true, layer: 'area-rule', ruleTargetId: 'parceiros' });
    expect(await check('parceiros.oficiais', 'create-space')).toEqual({ allowed: false, layer: 'page-rule', ruleTargetId: 'parceiros.oficiais' });
    expect(await check('academia', 'moderate')).toEqual({ allowed: false, layer: 'area-rule', ruleTargetId: 'academia' });
    expect(await check('academia', 'moderate', brunoId)).toEqual({ allowed: true, layer: 'admin', ruleTargetId: null });
    expect(await check('academia', 'view', carlaId)).toEqual({ allowed: false, layer: 'inactive', ruleTargetId: null });

    await json(request('PUT', `${accessPaths.rules}/parceiros.empreendedores/view`, token, { rule: { levelAndPlan: null, roleIds: [seededFunctionIds.empreendedor] }, expectedRule: null }));
    expect(await check('parceiros.empreendedores', 'view')).toEqual({ allowed: false, layer: 'page-rule', ruleTargetId: 'parceiros.empreendedores' });

    await json(request('POST', account(anaId, '/overrides'), token, { targetId: 'academia', action: 'view', effect: 'deny', reason: 'Pausa.', expiresAt: null }), 201);
    expect(await check('academia.aula-ao-vivo', 'view')).toEqual({ allowed: false, layer: 'override-deny', ruleTargetId: 'academia' });

    await json(request('PUT', account(anaId, '/standing'), token, { state: 'banned', until: null, reason: 'Spam.', expectedState: 'ok' }));
    expect(await check('academia', 'view')).toEqual({ allowed: false, layer: 'standing', ruleTargetId: null });
  });

  it('refuses a check with a missing or extra query key, or an unknown account', async () => {
    const token = adminToken();

    await expectFixture(request('GET', `${accessPaths.check}?accountId=${anaId}&targetId=academia`, token), invalidInput);
    await expectFixture(request('GET', `${accessPaths.check}?accountId=${adminRoleId}&targetId=academia&action=view`, token), notFound);
  });

  it('changes a level by hand, a plan and the frozen flag, refusing stale reads', async () => {
    const token = adminToken();
    const level = parseAccountAccess(await json(request('PUT', account(anaId, '/level'), token, { levelId: 'grower', expectedLevelId: 'aluno' })));
    const plan = parseAccountAccess(await json(request('PUT', account(anaId, '/plan'), token, { planId: 'advanced', expectedPlanId: 'basic' })));
    const frozen = parseAccountAccess(await json(request('PUT', account(anaId, '/progression'), token, { frozen: true, expectedFrozen: false })));

    expect(level).toMatchObject({ levelId: 'grower', levelSource: 'admin' });
    expect(plan.planId).toBe('advanced');
    expect(frozen.progressionFrozen).toBe(true);
    await expectFixture(request('PUT', account(anaId, '/level'), token, { levelId: 'breeder', expectedLevelId: 'aluno' }), stale);
    await expectFixture(request('PUT', account(anaId, '/plan'), token, { planId: 'gold', expectedPlanId: 'advanced' }), invalidInput);
  });

  it('promotes with XP up to the level reached, never down, and never while frozen', async () => {
    const token = adminToken();
    const adjust = async (delta: number) =>
      parseAccountAccess(await json(request('POST', account(danielId, '/xp-adjustments'), token, { delta, reason: 'Ajuste.' })));

    expect(await adjust(350)).toMatchObject({ xp: 350, levelId: 'grower', levelSource: 'progression' });
    expect(await adjust(-1000)).toMatchObject({ xp: 0, levelId: 'grower' });
    await json(request('PUT', account(danielId, '/progression'), token, { frozen: true, expectedFrozen: false }));
    expect(await adjust(5000)).toMatchObject({ xp: 5000, levelId: 'grower' });
    await expectFixture(request('POST', account(danielId, '/xp-adjustments'), token, { delta: 0, reason: 'Nada.' }), invalidInput);
  });

  it('promotes at once when a threshold is lowered, and refuses thresholds out of order', async () => {
    const token = adminToken();
    const current = catalogDefault.body.levels.map(({ id, minXp }) => ({ id, minXp }));
    const lowered = current.map((level) => (level.id === 'grower' ? { ...level, minXp: 120 } : level));

    expect(parseLevels(await json(request('PUT', accessPaths.levels, token, { levels: lowered, expectedLevels: current })))[2]?.minXp).toBe(120);
    expect(parseAccountAccess(await json(request('GET', account(anaId), token))).levelId).toBe('grower');
    await expectFixture(request('PUT', accessPaths.levels, token, { levels: current, expectedLevels: current }), stale);
    await expectFixture(request('PUT', accessPaths.levels, token, { levels: [...lowered].reverse(), expectedLevels: lowered }), invalidInput);
  });

  it('suspends and lifts a standing, never on the signed-in account or another admin', async () => {
    const token = adminToken();
    const until = inAWeek();
    const suspended = parseAccountAccess(await json(request('PUT', account(anaId, '/standing'), token, { state: 'suspended', until, reason: 'Spam.', expectedState: 'ok' })));

    expect(suspended.standing).toEqual({ state: 'suspended', until, reason: 'Spam.' });
    await expectFixture(request('PUT', account(anaId, '/standing'), token, { state: 'ok', until: null, reason: null, expectedState: 'ok' }), stale);
    await json(request('PUT', account(anaId, '/standing'), token, { state: 'ok', until: null, reason: null, expectedState: 'suspended' }));
    await expectFixture(request('PUT', account(brunoId, '/standing'), token, { state: 'banned', until: null, reason: 'x', expectedState: 'ok' }), self);
    await expectFixture(request('PUT', account(anaId, '/standing'), token, { state: 'suspended', until: null, reason: 'x', expectedState: 'ok' }), invalidInput);
  });

  it('adds and removes overrides, refusing an admin target and an unknown override', async () => {
    const token = adminToken();
    const other = findMockAccount(carlaId);
    if (other !== undefined) {
      other.roleIds = [adminRoleId];
    }

    const added = parseAccountAccess(
      await json(request('POST', account(anaId, '/overrides'), token, { targetId: 'parceiros.criadores', action: 'create-space', effect: 'allow', reason: 'Convite.', expiresAt: inAWeek() }), 201),
    );
    expect(added.overrides).toHaveLength(2);

    const removed = parseAccountAccess(await json(request('DELETE', account(anaId, `/overrides/${anaOverrideId}`), token)));
    expect(removed.overrides.map((override) => override.targetId)).toEqual(['parceiros.criadores']);

    await expectFixture(request('DELETE', account(anaId, `/overrides/${anaOverrideId}`), token), notFound);
    await expectFixture(request('POST', account(carlaId, '/overrides'), token, { targetId: 'diarios', action: 'view', effect: 'deny', reason: 'x', expiresAt: null }), targetIsAdmin);
    await expectFixture(request('POST', account(anaId, '/overrides'), token, { targetId: 'gestao', action: 'view', effect: 'deny', reason: 'x', expiresAt: null }), notFound);
    await expectFixture(request('POST', account(anaId, '/overrides'), token, { targetId: 'diarios', action: 'view', effect: 'deny', reason: ' x', expiresAt: null }), invalidInput);
  });

  it('answers 404 for an unknown account', async () => {
    await expectFixture(request('GET', account(adminRoleId), adminToken()), notFound);
  });
});
