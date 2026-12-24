import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import {
  type SecondFactorDevice,
  type SecondFactorEnrollment,
  parseAccountBody,
  parseEnrollBody,
  parseNoContent,
  parseStatusBody,
} from './secondFactorContract';

/** The `/admin` routes of `contracts/second-factor/v1/`; the code goes through the session client. */
export const secondFactorPaths = {
  status: '/admin/second-factor',
  factors: '/admin/second-factor/factors',
  remove: (id: string) => `/admin/second-factor/factors/${encodeURIComponent(id)}/remove`,
  account: (id: string) => `/admin/accounts/${encodeURIComponent(id)}/second-factor`,
  accountRemove: (id: string) => `/admin/accounts/${encodeURIComponent(id)}/second-factor/remove`,
} as const;

export const secondFactorKeys = {
  status: ['second-factor'] as const,
  account: (id: string) => ['second-factor', 'account', id] as const,
};

/** The signed-in admin's level and devices: the gate, the sign-in step and «Perfil» share it. */
export function useSecondFactorStatus(enabled = true) {
  return useQuery({
    queryKey: secondFactorKeys.status,
    queryFn: ({ signal }) => requestJson('GET', secondFactorPaths.status, { parse: parseStatusBody, signal }),
    enabled,
  });
}

/** Another account's devices, in «Gestão» › «Pessoas». */
export function useAccountSecondFactor(accountId: string) {
  return useQuery({
    queryKey: secondFactorKeys.account(accountId),
    queryFn: ({ signal }) => requestJson('GET', secondFactorPaths.account(accountId), { parse: parseAccountBody, signal }),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const secondFactorApi = {
  enroll: (name: string): Promise<SecondFactorEnrollment> =>
    requestJson('POST', secondFactorPaths.factors, { body: { name }, parse: parseEnrollBody, signal: writeSignal() }),
  removeOwn: (id: string): Promise<null> =>
    requestJson('POST', secondFactorPaths.remove(id), { body: {}, parse: parseNoContent, signal: writeSignal() }),
  removeOfAccount: (accountId: string): Promise<null> =>
    requestJson('POST', secondFactorPaths.accountRemove(accountId), { body: {}, parse: parseNoContent, signal: writeSignal() }),
};

export type { SecondFactorDevice };
