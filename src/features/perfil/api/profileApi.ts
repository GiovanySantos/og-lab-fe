import { useQuery } from '@tanstack/react-query';

import { HttpError, getBlob, requestJson } from '../../../lib/http';
import { isRecord } from '../../../lib/json';
import { type ZipEntry, zipStored } from '../../../lib/zip';
import { imagePath, imageTypes } from '../../media/api/mediaContract';
import {
  type AccountExport,
  type LegalStanding,
  type PrivacyChoices,
  type Profile,
  type ProfilePhoto,
  type Pronoun,
  parseErasureBody,
  parseExportBody,
  parseLegalBody,
  parseNoContent,
  parsePhotoBody,
  parsePrivacyBody,
  parseProfileBody,
} from './profileContract';

/** The backend's `/profile` routes (`contracts/profile/v1/`), on the app's own origin. */
export const profilePaths = {
  profile: '/profile',
  identity: '/profile/identity',
  pronoun: '/profile/pronoun',
  password: '/profile/password',
  erasure: '/profile/erasure',
  export: '/profile/export',
  privacy: '/profile/privacy',
  photo: '/profile/photo',
  photos: '/profile/photos',
  legal: '/profile/legal',
} as const;

export const profileKeys = {
  profile: ['profile'] as const,
  privacy: ['profile', 'privacy'] as const,
  photo: ['profile', 'photo'] as const,
  legal: ['profile', 'legal'] as const,
};

/** The signed-in person's profile: the greeting, the nickname dialog, the avatar and «Perfil» share it. */
export function useProfile() {
  return useQuery({
    queryKey: profileKeys.profile,
    queryFn: ({ signal }) => requestJson('GET', profilePaths.profile, { parse: parseProfileBody, signal }),
  });
}

/** Whether the account accepted the terms and the privacy notice in force: the acceptance over every signed-in page reads it. */
export function useLegalStanding() {
  return useQuery({
    queryKey: profileKeys.legal,
    queryFn: ({ signal }) => requestJson('GET', profilePaths.legal, { parse: parseLegalBody, signal }),
  });
}

/** The account's privacy choices, for «Perfil» alone. */
export function usePrivacy() {
  return useQuery({
    queryKey: profileKeys.privacy,
    queryFn: ({ signal }) => requestJson('GET', profilePaths.privacy, { parse: parsePrivacyBody, signal }),
  });
}

/** The account's photo (reading 13): «Perfil» and the account menu share it. */
export function useProfilePhoto() {
  return useQuery({
    queryKey: profileKeys.photo,
    queryFn: ({ signal }) => requestJson('GET', profilePaths.photo, { parse: parsePhotoBody, signal }),
  });
}

/** Writes are never cancelled from the screen: once sent, their answer always lands. */
function writeSignal(): AbortSignal {
  return new AbortController().signal;
}

export const profileApi = {
  saveIdentity: (displayName: string, nickname: string): Promise<Profile> =>
    requestJson('PUT', profilePaths.identity, {
      body: { displayName, nickname },
      parse: parseProfileBody,
      signal: writeSignal(),
    }),
  savePronoun: (pronoun: Pronoun | null): Promise<Profile> =>
    requestJson('PUT', profilePaths.pronoun, { body: { pronoun }, parse: parseProfileBody, signal: writeSignal() }),
  changePassword: (currentPassword: string, newPassword: string): Promise<null> =>
    requestJson('POST', profilePaths.password, {
      body: { currentPassword, newPassword },
      parse: parseNoContent,
      signal: writeSignal(),
    }),
  /** Schedules the account's erasure 7 days ahead and ends every session, this one included. */
  requestErasure: (password: string): Promise<{ readonly eraseAfter: string }> =>
    requestJson('POST', profilePaths.erasure, { body: { password }, parse: parseErasureBody, signal: writeSignal() }),
  /** Saves whether «Dados» may count the account's activity; `false` also erases what was counted. */
  saveActivityMetrics: (activityMetrics: boolean): Promise<PrivacyChoices> =>
    requestJson('PUT', profilePaths.privacy, { body: { activityMetrics }, parse: parsePrivacyBody, signal: writeSignal() }),
  /** Makes a sent avatar image the photo, or removes it with `null`; the previous one is deleted. */
  savePhoto: (imageId: string | null): Promise<ProfilePhoto> =>
    requestJson('PUT', profilePaths.photo, { body: { imageId }, parse: parsePhotoBody, signal: writeSignal() }),
  /** Accepts these versions of the terms and the privacy notice, declaring 18 or older. */
  acceptLegal: (versions: { readonly termsVersion: string; readonly privacyVersion: string }): Promise<LegalStanding> =>
    requestJson('PUT', profilePaths.legal, { body: { ...versions, adult: true }, parse: parseLegalBody, signal: writeSignal() }),
  /** Everything og-lab-be holds about the account and everything it wrote, as one object. */
  exportData: (): Promise<AccountExport> =>
    requestJson('GET', profilePaths.export, { parse: parseExportBody, signal: writeSignal() }),
};

/** The file name of an export: «oglab-meus-dados-2026-12-22.zip», by the export's local day. */
export function exportFileName(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `oglab-meus-dados-${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.zip`;
}

const imageExtensions: Readonly<Record<(typeof imageTypes)[number], string>> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** The export's images that still have a file the account may read: attached, or pending before expiry. */
export function exportedImageFiles(data: AccountExport, now: Date): readonly { readonly id: string; readonly extension: string }[] {
  const images = data['images'];
  if (!Array.isArray(images)) {
    return [];
  }
  return images.flatMap((image: unknown) => {
    if (!isRecord(image) || typeof image['id'] !== 'string') {
      return [];
    }
    const type = imageTypes.find((option) => option === image['contentType']);
    const expiresAt = typeof image['expiresAt'] === 'string' ? Date.parse(image['expiresAt']) : Number.NaN;
    const live = image['state'] === 'attached' || (image['state'] === 'pending' && expiresAt > now.getTime());
    return type !== undefined && live ? [{ id: image['id'], extension: imageExtensions[type] }] : [];
  });
}

/**
 * Reads each of the export's own images (media v1, reading 9), one at a time to stay within the
 * reads' limit. An image deleted or expired since the export answers 404 and is left out; any
 * other failure fails the whole export, so no archive is saved with files silently missing.
 */
export async function readExportImages(data: AccountExport, now: Date, signal: AbortSignal): Promise<readonly ZipEntry[]> {
  const entries: ZipEntry[] = [];
  for (const { id, extension } of exportedImageFiles(data, now)) {
    try {
      const blob = await getBlob(imagePath(id), signal);
      entries.push({ name: `imagens/${id}.${extension}`, data: new Uint8Array(await blob.arrayBuffer()) });
    } catch (error) {
      if (!(error instanceof HttpError && error.status === 404)) {
        throw error;
      }
    }
  }
  return entries;
}

/**
 * Saves the export as one ZIP, `dados.json` and the image files under `imagens/`, through a
 * temporary link, so nothing of it stays in the page.
 */
export function saveExport(data: AccountExport, images: readonly ZipEntry[], now: Date = new Date()): void {
  const json: ZipEntry = { name: 'dados.json', data: new TextEncoder().encode(JSON.stringify(data, null, 2)) };
  const url = URL.createObjectURL(zipStored([json, ...images], now));
  const link = document.createElement('a');
  link.href = url;
  link.download = exportFileName(now);
  link.click();
  URL.revokeObjectURL(url);
}

/** The greeting's word by pronoun (docs/specs/home.md): «bem-vinde» when none is chosen. */
export function welcomeWord(pronoun: Pronoun | null): string {
  if (pronoun === 'ela') {
    return 'bem-vinda';
  }
  return pronoun === 'ele' ? 'bem-vindo' : 'bem-vinde';
}

/** The first word of the display name, as the greeting uses it. */
export function firstName(displayName: string): string {
  return displayName.trim().split(/\s+/u)[0] ?? '';
}

/** «Seja bem-vinda, Ana!», or without a name when the display name is empty. */
export function greeting(displayName: string, pronoun: Pronoun | null): string {
  const name = firstName(displayName);
  return name === '' ? `Seja ${welcomeWord(pronoun)}!` : `Seja ${welcomeWord(pronoun)}, ${name}!`;
}

/** The avatar's initials: the first letters of the first and last words of the name, or of the e-mail. */
export function initialsOf(displayName: string | null, email: string): string {
  const words = (displayName ?? '').trim().split(/\s+/u).filter((word) => word !== '');
  const first = words[0];
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  const letters = first === undefined ? Array.from(email).slice(0, 1) : [first, last].map((word) => Array.from(word ?? '')[0] ?? '');

  return letters.join('').toLocaleUpperCase('pt-BR');
}
