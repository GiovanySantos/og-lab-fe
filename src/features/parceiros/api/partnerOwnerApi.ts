import { type QueryClient, useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { partnerPaths } from './partnerPaths';
import {
  type MySpaces,
  type OwnSpace,
  type PartnerContentInput,
  type PartnerSectionId,
  parseMySpaces,
  parseNoContent,
  parseOwnSpaceBody,
} from './partnersContract';

/** The owner's side of `contracts/partners/v1/`: «Meu espaço» and its review. */
export const partnerOwnerKeys = {
  mine: ['partners', 'mine'] as const,
};

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

/** The reader's spaces, in section order, and the sections where they may still create one. */
export function useMySpaces() {
  return useQuery({
    queryKey: partnerOwnerKeys.mine,
    queryFn: ({ signal }) => partnerOwnerApi.mine(signal),
  });
}

/**
 * Every write names the `updatedAt` of the space as it was last read (contract, «Own space»), so
 * a change made elsewhere meanwhile answers `stale.json` instead of being overwritten.
 */
export const partnerOwnerApi = {
  mine: (signal: AbortSignal): Promise<MySpaces> => requestJson('GET', partnerPaths.mine, { parse: parseMySpaces, signal }),
  create: (section: PartnerSectionId, content: PartnerContentInput): Promise<OwnSpace> =>
    requestJson('POST', partnerPaths.mine, { body: { section, content }, parse: parseOwnSpaceBody, signal: writeSignal() }),
  save: (space: OwnSpace, content: PartnerContentInput): Promise<OwnSpace> =>
    requestJson('PUT', partnerPaths.ownSpace(space.id), {
      body: { content, expectedUpdatedAt: space.updatedAt },
      parse: parseOwnSpaceBody,
      signal: writeSignal(),
    }),
  submit: (space: OwnSpace): Promise<OwnSpace> =>
    requestJson('POST', partnerPaths.submission(space.id), {
      body: { expectedUpdatedAt: space.updatedAt },
      parse: parseOwnSpaceBody,
      signal: writeSignal(),
    }),
  discard: (id: string): Promise<null> =>
    requestJson('DELETE', partnerPaths.draft(id), { parse: parseNoContent, signal: writeSignal() }),
};

/** A space the server answered with takes its place in «Meu espaço»'s reading. */
export function storeOwnSpace(queryClient: QueryClient, updated: OwnSpace): void {
  queryClient.setQueryData<MySpaces>(partnerOwnerKeys.mine, (data) =>
    data === undefined
      ? data
      : {
          spaces: data.spaces.some((space) => space.id === updated.id)
            ? data.spaces.map((space) => (space.id === updated.id ? updated : space))
            : [...data.spaces, updated],
          canCreateIn: data.canCreateIn.filter((section) => section.id !== updated.section.id),
        },
  );
}

/** The spaces' reading is read again (after a stale write, a discard or a creation). */
export function refreshMySpaces(queryClient: QueryClient): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: partnerOwnerKeys.mine });
}
