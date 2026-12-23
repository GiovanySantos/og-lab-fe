import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { getBlob, requestJson } from '../../../lib/http';
import {
  type ImageUse,
  type MediaSpace,
  type UploadedImage,
  imagePath,
  parseMediaSpace,
  parseUploadedImage,
  parseUploadsStatus,
} from './mediaContract';

/** The routes of media v1 that answer JSON, besides sending an image. */
export const mediaPaths = {
  uploads: '/media/uploads',
  space: '/admin/media/space',
} as const;

/** Sends an image's bytes (`POST /media/images?use=…`); it stays pending until an area attaches it. */
export function uploadImage(use: ImageUse, image: Blob): Promise<UploadedImage> {
  return requestJson('POST', `/media/images?use=${use}`, {
    body: image,
    parse: parseUploadedImage,
    signal: new AbortController().signal,
    timeoutMs: 60_000,
  });
}

export const mediaKeys = {
  image: (id: string) => ['media', 'image', id] as const,
  uploads: ['media', 'uploads'] as const,
  /** Under `['admin']`, with the other staff reads. */
  space: ['admin', 'media-space'] as const,
};

/** An image of media v1 as the page shows it: its address once read, and whether reading it failed. */
export interface ImageState {
  /** An object URL for the bytes, or `null` while they load, for no id, or when they cannot be read. */
  readonly url: string | null;
  /** The bytes could not be read: the image is gone, the reader may not see it, or the request failed. */
  readonly failed: boolean;
}

/**
 * Whether sending images is paused now (reading 8), for every member. A screen that sends images
 * reads it to say so before a file is chosen; while it loads or fails, sending stays offered and
 * a paused upload still gets its own message.
 */
export function useUploadsStatus() {
  return useQuery({
    queryKey: mediaKeys.uploads,
    queryFn: ({ signal }) => requestJson('GET', mediaPaths.uploads, { parse: parseUploadsStatus, signal }),
  });
}

/** The environment's image space, for «Gestão» (admins only). */
export function useMediaSpace() {
  return useQuery({
    queryKey: mediaKeys.space,
    queryFn: ({ signal }) => requestJson('GET', mediaPaths.space, { parse: parseMediaSpace, signal }),
  });
}

/** An admin's decision on the space: a new ceiling in bytes, and whether to hold the uploads. */
export interface SpaceDecisionInput {
  readonly ceilingBytes: number;
  readonly held: boolean;
}

/** `PUT /admin/media/space`. Never cancelled from the screen: once sent, its answer always lands. */
export function decideMediaSpace(input: SpaceDecisionInput): Promise<MediaSpace> {
  return requestJson('PUT', mediaPaths.space, { body: input, parse: parseMediaSpace, signal: new AbortController().signal });
}

/** Saves a decision, keeps the space it answers and reads the uploads' status again. */
export function useDecideMediaSpace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: decideMediaSpace,
    onSuccess: (space) => {
      queryClient.setQueryData(mediaKeys.space, space);
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: mediaKeys.uploads });
    },
    gcTime: 0,
  });
}

/**
 * An image of media v1 as an address the page can show, and whether it failed. The bytes come
 * with the session's token, so a plain `<img src>` cannot read them; the browser's own cache
 * keeps them for a day, and the query keeps the bytes while the screen lives, since they never
 * change under an id.
 */
export function useImage(id: string | null): ImageState {
  const image = useQuery({
    queryKey: mediaKeys.image(id ?? ''),
    queryFn: ({ signal }) => getBlob(imagePath(id ?? ''), signal),
    enabled: id !== null,
    staleTime: Infinity,
    retry: false,
  });
  const blob = id === null ? undefined : image.data;
  const url = useMemo(() => (blob === undefined ? null : URL.createObjectURL(blob)), [blob]);

  useEffect(
    () => () => {
      if (url !== null) {
        URL.revokeObjectURL(url);
      }
    },
    [url],
  );

  return { url, failed: id !== null && image.isError };
}

/** `useImage`'s address alone, `null` while it loads, for no id, or when it cannot be read. */
export function useImageUrl(id: string | null): string | null {
  return useImage(id).url;
}
