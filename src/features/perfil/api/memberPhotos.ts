import { useQuery } from '@tanstack/react-query';

import { requestJson } from '../../../lib/http';
import { profilePaths } from './profileApi';
import { type MemberPhoto, parsePhotosBody } from './profileContract';

/** The most nicknames one request asks for (reading 15). */
export const memberPhotosBatchSize = 50;

/** How long an answer is kept before an avatar on screen asks again: five minutes. */
export const memberPhotoStaleMs = 5 * 60_000;

/** How long the avatars drawn together wait, so their nicknames go in one request. */
export const memberPhotosGatherMs = 10;

export const memberPhotoKeys = {
  all: ['profile', 'photos'] as const,
  of: (nickname: string) => ['profile', 'photos', nickname] as const,
};

interface Waiting {
  readonly resolve: (imageId: string | null) => void;
  readonly reject: (error: unknown) => void;
}

const waiting = new Map<string, Waiting[]>();
let gathering: ReturnType<typeof setTimeout> | null = null;

/** Sends what gathered, at most 50 nicknames a request, and answers each avatar that waited. */
function sendGathered(): void {
  gathering = null;
  const batch = [...waiting.entries()];
  waiting.clear();

  for (let start = 0; start < batch.length; start += memberPhotosBatchSize) {
    const chunk = batch.slice(start, start + memberPhotosBatchSize);
    const nicknames = chunk.map(([nickname]) => encodeURIComponent(nickname)).join(',');

    requestJson('GET', `${profilePaths.photos}?nicknames=${nicknames}`, {
      parse: parsePhotosBody,
      // Shared by every avatar of the batch, so no one screen cancels it.
      signal: new AbortController().signal,
    }).then(
      (photos: readonly MemberPhoto[]) => {
        const found = new Map(photos.map((photo) => [photo.nickname, photo.imageId]));

        for (const [nickname, avatars] of chunk) {
          for (const avatar of avatars) {
            avatar.resolve(found.get(nickname) ?? null);
          }
        }
      },
      (error: unknown) => {
        for (const [, avatars] of chunk) {
          for (const avatar of avatars) {
            avatar.reject(error);
          }
        }
      },
    );
  }
}

/** A nickname's photo id, `null` for none; asked together with the other avatars drawn now. */
export function memberPhotoId(nickname: string): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const key = nickname.toLowerCase();
    const avatars = waiting.get(key);

    if (avatars === undefined) {
      waiting.set(key, [{ resolve, reject }]);
    } else {
      avatars.push({ resolve, reject });
    }
    gathering ??= setTimeout(sendGathered, memberPhotosGatherMs);
  });
}

/**
 * The photo id of the member behind an avatar, `null` while it loads, for none or when it fails.
 * Kept for five minutes; a failure leaves the initials, unretried.
 */
export function useMemberPhotoId(nickname: string): string | null {
  const photo = useQuery({
    queryKey: memberPhotoKeys.of(nickname.toLowerCase()),
    queryFn: () => memberPhotoId(nickname),
    staleTime: memberPhotoStaleMs,
    retry: false,
  });

  return photo.data ?? null;
}
