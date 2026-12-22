import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';

import { getBlob, requestJson } from '../../../lib/http';
import { type ImageUse, type UploadedImage, imagePath, parseUploadedImage } from './mediaContract';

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
};

/**
 * An image of media v1 as an address the page can show, or `null` while it loads, for no id, or
 * when it cannot be read. The bytes come with the session's token, so a plain `<img src>`
 * cannot read them; the browser's own cache keeps them for a day, and the query keeps the bytes
 * while the screen lives, since they never change under an id.
 */
export function useImageUrl(id: string | null): string | null {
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

  return url;
}
