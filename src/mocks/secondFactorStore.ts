import statusOn from '../../contracts/second-factor/v1/status.on.json';
import enrollDefault from '../../contracts/second-factor/v1/enroll.default.json';
import { adminRoleId } from '../features/gestao/api/adminContract';
import { anaId, brunoId, findMockAccount } from './mockDirectory';

/**
 * The admins' devices behind the second factor mocks (`contracts/second-factor/v1/`), for
 * development and tests. `off`: nobody has a device and the requirement is a week away. `on`:
 * Bruno has «Celular», so his sign-in asks for a code. `two`: Bruno also has «Tablet reserva».
 * `required`: nobody has a device and the requirement has started. `team`: as `two`, and Ana
 * Souza also holds `admin` with her own «Celular», for «Remover verificação» in «Pessoas». The
 * directory must be reset first. The mock's one good code
 * is `123456`; any other answers `code-invalid.json`.
 */
export type SecondFactorScenario = 'off' | 'on' | 'two' | 'required' | 'team';

const secondFactorScenarios: readonly SecondFactorScenario[] = ['off', 'on', 'two', 'required', 'team'];

export const mockGoodCode = '123456';

export interface MockDevice {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
}

interface Pending {
  readonly personId: string;
  readonly name: string;
}

const seededDevices: readonly MockDevice[] = statusOn.body.secondFactor.factors;
const pastRequirement = '2026-12-01T14:00:00.000Z';
/**
 * Seven days from now, as og-lab-be sets it after its migration: a fixed instant, such as the
 * fixtures' `requiredFrom`, falls into the past one day and turns every admin away from «Gestão»
 * and «Dados» in the tests and in `npm run dev`.
 */
const requirementLeadMs = 7 * 24 * 60 * 60 * 1000;

function futureRequirement(): string {
  return new Date(Date.now() + requirementLeadMs).toISOString();
}

let devices = new Map<string, MockDevice[]>();
let pending = new Map<string, Pending>();
let requiredFrom: string | null = futureRequirement();
let enrollments = 0;

/** Back to `scenario`'s devices (after each test; when the dev worker starts). */
export function resetMockSecondFactor(scenario: SecondFactorScenario = 'off'): void {
  devices = new Map();
  pending = new Map();
  enrollments = 0;
  requiredFrom = scenario === 'required' ? pastRequirement : futureRequirement();
  if (scenario === 'on') {
    devices.set(brunoId, seededDevices.slice(0, 1));
  } else if (scenario === 'two' || scenario === 'team') {
    devices.set(brunoId, [...seededDevices]);
  }
  if (scenario === 'team') {
    findMockAccount(anaId)?.roleIds.push(adminRoleId);
    devices.set(anaId, seededDevices.slice(0, 1));
  }
}

export function readSecondFactorScenario(value: string | null): SecondFactorScenario {
  return secondFactorScenarios.find((scenario) => scenario === value) ?? 'off';
}

export function mockDevicesOf(personId: string): readonly MockDevice[] {
  return devices.get(personId) ?? [];
}

export function mockRequiredFrom(): string | null {
  return requiredFrom;
}

/** Whether the requirement has started for an account with no device. */
export function mockRequirementStarted(): boolean {
  return requiredFrom !== null && Date.parse(requiredFrom) <= Date.now();
}

export type EnrollOutcome = { readonly ok: true; readonly factorId: string } | { readonly ok: false; readonly refusal: 'nameTaken' | 'tooMany' };

/** Starts a registration, discarding any other the account left unfinished. */
export function startMockEnrollment(personId: string, name: string): EnrollOutcome {
  const own = mockDevicesOf(personId);

  if (own.some((device) => device.name === name)) {
    return { ok: false, refusal: 'nameTaken' };
  }
  if (own.length >= 5) {
    return { ok: false, refusal: 'tooMany' };
  }
  for (const [id, entry] of [...pending.entries()]) {
    if (entry.personId === personId) {
      pending.delete(id);
    }
  }
  enrollments += 1;
  // The fixture's id for the first registration, so screenshots and tests read the fixture.
  const factorId =
    enrollments === 1 ? enrollDefault.body.enrollment.factorId : `e2b7d4a9-1c6f-4a3e-9d8b-${String(enrollments).padStart(12, '0')}`;
  pending.set(factorId, { personId, name });
  return { ok: true, factorId };
}

/**
 * Checks a code against one of the account's devices, or its pending registration, which then
 * becomes a device. `false` for a wrong code or a factor that is not the account's.
 */
export function confirmMockCode(personId: string, factorId: string, code: string): boolean {
  if (code !== mockGoodCode) {
    return false;
  }

  const registration = pending.get(factorId);

  if (registration?.personId === personId) {
    pending.delete(factorId);
    devices.set(personId, [...mockDevicesOf(personId), { id: factorId, name: registration.name, createdAt: new Date().toISOString() }]);
    return true;
  }
  return mockDevicesOf(personId).some((device) => device.id === factorId);
}

export type RemoveOutcome = 'removed' | 'notFound' | 'last';

export function removeMockDevice(personId: string, factorId: string): RemoveOutcome {
  const own = mockDevicesOf(personId);

  if (!own.some((device) => device.id === factorId)) {
    return 'notFound';
  }
  if (own.length === 1) {
    return 'last';
  }
  devices.set(
    personId,
    own.filter((device) => device.id !== factorId),
  );
  return 'removed';
}

/** Another admin's removal: every device of the account at once. */
export function removeAllMockDevices(personId: string): void {
  devices.delete(personId);
}
