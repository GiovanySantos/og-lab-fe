import codeRequired from '../../contracts/second-factor/v1/code-required.json';
import enrollmentRequired from '../../contracts/second-factor/v1/enrollment-required.json';
import { mockDevicesOf, mockRequirementStarted } from './secondFactorStore';
import { fixtureResponse, mockCodeRequired } from './sessionHandlers';

/**
 * The gate of `contracts/second-factor/v1/` on «Gestão» and «Dados», after the admin check:
 * `code-required.json` for an admin with a device whose session has not confirmed a code,
 * `enrollment-required.json` for one with no device once the requirement started, else `null`.
 */
export function refuseBySecondFactor(token: string | null, personId: string): Response | null {
  if (mockCodeRequired(token, personId)) {
    return fixtureResponse(codeRequired);
  }
  if (mockDevicesOf(personId).length === 0 && mockRequirementStarted()) {
    return fixtureResponse(enrollmentRequired);
  }
  return null;
}
