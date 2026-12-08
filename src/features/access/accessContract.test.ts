import { describe, expect, it } from 'vitest';

import accountAccessCreated from '../../../contracts/access/v1/account-access.created.json';
import accountAccessDefault from '../../../contracts/access/v1/account-access.default.json';
import catalogDefault from '../../../contracts/access/v1/catalog.default.json';
import checkDefault from '../../../contracts/access/v1/check.default.json';
import checkDenied from '../../../contracts/access/v1/check.denied.json';
import forbidden from '../../../contracts/access/v1/forbidden.json';
import invalidInput from '../../../contracts/access/v1/invalid-input.json';
import levelsDefault from '../../../contracts/access/v1/levels.default.json';
import meDefault from '../../../contracts/access/v1/me.default.json';
import notFound from '../../../contracts/access/v1/not-found.json';
import rateLimited from '../../../contracts/access/v1/rate-limited.json';
import ruleCleared from '../../../contracts/access/v1/rule.cleared.json';
import ruleDefault from '../../../contracts/access/v1/rule.default.json';
import rulesDefault from '../../../contracts/access/v1/rules.default.json';
import self from '../../../contracts/access/v1/self.json';
import stale from '../../../contracts/access/v1/stale.json';
import targetIsAdmin from '../../../contracts/access/v1/target-is-admin.json';
import unavailable from '../../../contracts/access/v1/unavailable.json';
import {
  accessActions,
  parseAccountAccess,
  parseCatalog,
  parseCheck,
  parseLevels,
  parseMyAccess,
  parseRuleBody,
  parseRules,
  seededFunctionIds,
} from './accessContract';

const access = accountAccessDefault.body.accountAccess;
const catalog = catalogDefault.body;

function withAccess(change: Record<string, unknown>) {
  return { accountAccess: { ...access, ...change } };
}

describe('the access contract validator', () => {
  it('reads every success fixture as it is', () => {
    expect(parseMyAccess(meDefault.body)).toEqual(meDefault.body.access);
    expect(parseCatalog(catalogDefault.body)).toEqual(catalogDefault.body);
    expect(parseRules(rulesDefault.body)).toEqual(rulesDefault.body.rules);
    expect(parseRuleBody(ruleDefault.body)).toEqual(ruleDefault.body);
    expect(parseRuleBody(ruleCleared.body)).toEqual(ruleCleared.body);
    expect(parseLevels(levelsDefault.body)).toEqual(levelsDefault.body.levels);
    expect(parseCheck(checkDefault.body)).toEqual(checkDefault.body.check);
    expect(parseCheck(checkDenied.body)).toEqual(checkDenied.body.check);
    expect(parseAccountAccess(accountAccessDefault.body)).toEqual(access);
    expect(parseAccountAccess(accountAccessCreated.body)).toEqual(accountAccessCreated.body.accountAccess);
  });

  it('keeps the catalogue consistent: pages in known areas, with their area’s actions, levels and plans by rank', () => {
    const areas = new Map(catalog.areas.map((area) => [area.id, area.actions]));

    for (const page of catalog.pages) {
      if (page.areaId === null) {
        expect(page.gate).not.toBe('rules');
        expect(page.actions).toEqual(['view']);
      } else {
        expect(page.gate).toBe('rules');
        expect(page.id === page.areaId || page.id.startsWith(`${page.areaId}.`)).toBe(true);
        expect(areas.get(page.areaId)).toEqual(expect.arrayContaining(page.actions));
      }
    }
    for (const actions of areas.values()) {
      expect(actions).toEqual(accessActions.filter((action) => actions.includes(action)));
    }
    expect(catalog.levels.map(({ id, rank }) => [id, rank])).toEqual([
      ['novato', 1],
      ['aluno', 2],
      ['grower', 3],
      ['crosser', 4],
      ['polen-chucker', 5],
      ['breeder', 6],
    ]);
    expect(catalog.levels[0]?.minXp).toBe(0);
    expect(catalog.plans.map(({ id, rank }) => [id, rank])).toEqual([
      ['basic', 1],
      ['intermediate', 2],
      ['advanced', 3],
    ]);
  });

  it('seeds the rules that keep today’s access, naming the seeded functions', () => {
    expect(rulesDefault.body.rules).toEqual(
      expect.arrayContaining([
        { targetId: 'academia', action: 'create-content', rule: { levelAndPlan: null, roleIds: [seededFunctionIds.mestre] } },
        { targetId: 'academia', action: 'moderate', rule: { levelAndPlan: null, roleIds: [seededFunctionIds.moderador] } },
      ]),
    );
  });

  it.each([
    ['an extra key', withAccess({ email: 'ana.souza@example.com' })],
    ['a negative XP', withAccess({ xp: -1 })],
    ['another level source', withAccess({ levelSource: 'discord' })],
    ['a suspension with no end', withAccess({ standing: { state: 'suspended', until: null, reason: 'Spam.' } })],
    ['a ban with an end', withAccess({ standing: { state: 'banned', until: '2027-01-01T00:00:00.000Z', reason: 'Spam.' } })],
    ['a ban with no reason', withAccess({ standing: { state: 'banned', until: null, reason: null } })],
    ['an ok standing with a reason', withAccess({ standing: { state: 'ok', until: null, reason: 'Spam.' } })],
    ['a local expiry', withAccess({ overrides: [{ ...access.overrides[0], expiresAt: '2027-01-31T20:59:59-03:00' }] })],
    ['an unknown effect', withAccess({ overrides: [{ ...access.overrides[0], effect: 'mute' }] })],
    ['an override id that is not a UUID', withAccess({ overrides: [{ ...access.overrides[0], id: 'o1' }] })],
  ])('refuses an account access with %s', (_case, body) => {
    expect(() => parseAccountAccess(body)).toThrow();
  });

  it.each([
    ['a rule that allows no one', { targetId: 'diarios', action: 'view', rule: { levelAndPlan: null, roleIds: [] } }],
    ['an unknown action', { targetId: 'diarios', action: 'post', rule: null }],
    ['a target that is not a catalogue id', { targetId: 'Diários', action: 'view', rule: null }],
    ['a target over 80 characters', { targetId: 'a'.repeat(81), action: 'view', rule: null }],
    ['a repeated role id', { targetId: 'diarios', action: 'view', rule: { levelAndPlan: null, roleIds: [seededFunctionIds.coop, seededFunctionIds.coop] } }],
    ['a level and plan with an extra key', { targetId: 'diarios', action: 'view', rule: { levelAndPlan: { minLevelId: 'aluno', minPlanId: 'basic', maxLevelId: 'breeder' }, roleIds: [] } }],
  ])('refuses a rule entry with %s', (_case, body) => {
    expect(() => parseRuleBody(body)).toThrow();
  });

  it('refuses a removed rule inside the list, which holds only rules that exist', () => {
    expect(() => parseRules({ rules: [ruleCleared.body] })).toThrow();
  });

  it.each([
    ['a page with no actions', { access: { ...meDefault.body.access, pages: [{ id: 'inicio', actions: [] }] } }],
    ['a repeated action', { access: { ...meDefault.body.access, pages: [{ id: 'inicio', actions: ['view', 'view'] }] } }],
    ['a list that is not a list', { access: { ...meDefault.body.access, pages: {} } }],
    ['an admin flag that is not a boolean', { access: { ...meDefault.body.access, isAdmin: 'no' } }],
  ])('refuses my access with %s', (_case, body) => {
    expect(() => parseMyAccess(body)).toThrow();
  });

  it.each([
    ['an unknown gate', { ...catalog, pages: [{ ...catalog.pages[0], gate: 'members' }] }],
    ['a level ranked 0', { ...catalog, levels: [{ ...catalog.levels[0], rank: 0 }] }],
    ['a plan with an empty name', { ...catalog, plans: [{ ...catalog.plans[0], name: ' ' }] }],
    ['a fractional threshold', { ...catalog, levels: [{ ...catalog.levels[1], minXp: 1.5 }] }],
  ])('refuses a catalogue with %s', (_case, body) => {
    expect(() => parseCatalog(body)).toThrow();
  });

  it('refuses a check with an unknown layer', () => {
    expect(() => parseCheck({ check: { ...checkDefault.body.check, layer: 'plan' } })).toThrow();
  });
});

describe('the access refusals', () => {
  it.each([
    [invalidInput, 400],
    [forbidden, 403],
    [notFound, 404],
    [stale, 409],
    [self, 409],
    [targetIsAdmin, 409],
    [rateLimited, 429],
    [unavailable, 503],
  ] as const)('pins no-store and an error string (%#)', (fixture, status) => {
    expect(fixture.status).toBe(status);
    expect(fixture.headers['Cache-Control']).toBe('no-store');
    expect(Object.keys(fixture.body)).toEqual(['error']);
  });

  it('tells the 409s apart by their exact strings', () => {
    expect(new Set([stale.body.error, self.body.error, targetIsAdmin.body.error]).size).toBe(3);
  });

  it('sends a whole number of seconds in Retry-After', () => {
    expect(rateLimited.headers['Retry-After']).toMatch(/^[1-9]\d*$/);
  });
});
