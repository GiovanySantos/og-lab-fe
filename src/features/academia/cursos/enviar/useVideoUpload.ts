import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import type { VideoRequest } from '../../api/recordedCoursesContract';
import {
  abortUpload,
  completeUpload,
  isTeachingRefusal,
  reserveUpload,
  sendPart,
  teachingKeys,
  uploadFailureMessage,
  videoInvalidReason,
} from './teachingApi';
import { sendParts } from './uploadParts';
import type { UploadServices } from './uploadServices';
import type { StoredUpload } from './uploadStorage';
import { conversionFailureMessage } from './videoConverter';
import { durationToleranceSeconds, estimatedOutputBytes, formatDuration, matchesApprovedDuration, videoInvalidMessages } from './videoRules';

/**
 * Where the upload of one approved request stands (spec §4, «Enviar aula»):
 * - `loading`: looking for a converted video left on this device;
 * - `choose`: the teacher picks the file again (with why, after a failure);
 * - `converting`: Mediabunny writes the MP4 to the device, `fraction` from 0 to 1;
 * - `ready`: the converted video waits, with its preview;
 * - `uploading`: the parts go up, `partsDone` of `partCount`;
 * - `stopped`: the upload stopped and can go on from the next part;
 * - `checking`: the server joins the parts and checks the file;
 * - `done`: the lesson's video is ready;
 * - `closed`: the request can no longer take this video (expired, closed, over the limits).
 */
export type UploadStep =
  | { readonly kind: 'loading' }
  | { readonly kind: 'choose'; readonly message: string | null }
  | { readonly kind: 'converting'; readonly fraction: number }
  | { readonly kind: 'ready'; readonly file: File; readonly record: StoredUpload }
  | { readonly kind: 'uploading'; readonly file: File; readonly record: StoredUpload; readonly partsDone: number; readonly partCount: number }
  | { readonly kind: 'stopped'; readonly file: File; readonly record: StoredUpload; readonly message: string }
  | { readonly kind: 'checking' }
  | { readonly kind: 'done' }
  | { readonly kind: 'closed'; readonly message: string };

/** The note when a previous upload of this request was left on another device or browser. */
export const elsewhereMessage = 'Um envio deste pedido ficou pela metade em outro navegador. Escolha o vídeo de novo para enviar daqui.';
export const noStorageMessage =
  'Este navegador não deixa guardar o vídeo convertido. Use o Google Chrome ou o Microsoft Edge atualizado, no computador.';
export const noRoomMessage = 'Não há espaço livre no computador para o vídeo convertido. Libere espaço e tente de novo.';
export const resumeMessage = (done: number, count: number) =>
  `O envio parou em ${String(done)} de ${String(count)} partes. Continue de onde parou.`;

export function durationMismatchMessage(request: VideoRequest, durationSeconds: number): string {
  return `Este vídeo tem ${formatDuration(durationSeconds)}, e o pedido aprovado tem ${formatDuration(request.durationSeconds)}. Escolha o mesmo vídeo do pedido (até ${String(durationToleranceSeconds)} s de diferença).`;
}

/** The terminal refusals: the request cannot take this video any more. */
const closingRefusals = ['requestClosed', 'requestExpired', 'durationMismatch', 'overLimits', 'spaceFull'] as const;

function isAbort(error: unknown, signal: AbortSignal): boolean {
  return signal.aborted || (error instanceof DOMException && error.name === 'AbortError');
}

/**
 * Drives the upload of `request`'s video: picking and converting the file, then reserving,
 * sending each part (a failed part alone is retried), resuming after a reload from the record
 * on the device, completing and cleaning up. Cancelling aborts the upload on the server.
 */
export function useVideoUpload(request: VideoRequest, services: UploadServices) {
  const { storage, loadConverter } = services;
  const queryClient = useQueryClient();
  const [step, setStep] = useState<UploadStep>({ kind: 'loading' });
  const running = useRef<AbortController | null>(null);
  const requestId = request.id;
  // The video the request had when it opened; the parent keys this hook's screen by request.
  const [openedVideoId] = useState(request.videoId);

  const refreshTeaching = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: teachingKeys.teaching });
  }, [queryClient]);

  // What this device already holds for the request.
  useEffect(() => {
    const opened = new AbortController();
    void (async () => {
      const record = storage.readRecord(requestId);
      const file = record === null ? null : await storage.readFile(requestId);
      const usable = record !== null && file !== null && file.size === record.converted.sizeBytes;
      if (record !== null && !usable) {
        await storage.remove(requestId);
      }
      if (opened.signal.aborted) {
        return;
      }
      if (usable) {
        const { reservation, partsDone } = record;
        const resumable = reservation !== null && reservation.videoId === openedVideoId && partsDone > 0;
        setStep(
          resumable
            ? { kind: 'stopped', file, record, message: resumeMessage(partsDone, reservation.partCount) }
            : { kind: 'ready', file, record },
        );
        return;
      }
      setStep({ kind: 'choose', message: openedVideoId === null ? null : elsewhereMessage });
    })();
    return () => {
      opened.abort();
    };
  }, [requestId, openedVideoId, storage]);

  // Closing the tab mid-way loses the conversion or pauses the upload: the browser asks first.
  const busy = step.kind === 'converting' || step.kind === 'uploading' || step.kind === 'checking';
  useEffect(() => {
    if (!busy) {
      return undefined;
    }
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => {
      window.removeEventListener('beforeunload', warn);
    };
  }, [busy]);

  // Leaving the screen stops whatever runs; the record keeps what an upload already sent.
  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );

  const start = () => {
    running.current?.abort();
    const controller = new AbortController();
    running.current = controller;
    return controller.signal;
  };

  const convert = async (file: File) => {
    const signal = start();
    setStep({ kind: 'converting', fraction: 0 });
    try {
      const converter = await loadConverter();
      const probe = await converter.probe(file);
      if (!matchesApprovedDuration(request, probe.durationSeconds)) {
        setStep({ kind: 'choose', message: durationMismatchMessage(request, probe.durationSeconds) });
        return;
      }
      if (!(await storage.supported())) {
        setStep({ kind: 'choose', message: noStorageMessage });
        return;
      }
      if (!(await storage.hasRoomFor(estimatedOutputBytes(probe.durationSeconds) * 1.2))) {
        setStep({ kind: 'choose', message: noRoomMessage });
        return;
      }
      await storage.remove(requestId);
      const target = await storage.openTarget(requestId);
      const result = await converter.convert(file, {
        target,
        signal,
        onProgress: (fraction) => {
          if (!signal.aborted) {
            setStep({ kind: 'converting', fraction });
          }
        },
      });
      const converted = await storage.readFile(requestId);
      if (converted === null) {
        throw new Error('The converted video is not on the device');
      }
      const record: StoredUpload = { converted: { ...result, sizeBytes: converted.size }, reservation: null, partsDone: 0 };
      storage.writeRecord(requestId, record);
      setStep({ kind: 'ready', file: converted, record });
    } catch (error) {
      await storage.remove(requestId);
      if (!isAbort(error, signal)) {
        setStep({ kind: 'choose', message: conversionFailureMessage(error) });
      }
    }
  };

  const upload = async (file: File, stored: StoredUpload) => {
    const signal = start();
    let record = stored;
    const resumable =
      record.reservation !== null && record.reservation.videoId === request.videoId && record.partsDone < record.reservation.partCount;
    try {
      if (!resumable) {
        setStep({ kind: 'uploading', file, record, partsDone: 0, partCount: 0 });
        const { width, height, durationSeconds, sizeBytes } = record.converted;
        const reservation = await reserveUpload(requestId, { sizeBytes, durationSeconds, width, height }, signal);
        record = { ...record, reservation, partsDone: 0 };
        storage.writeRecord(requestId, record);
        refreshTeaching();
      }
      const reservation = record.reservation;
      if (reservation === null) {
        throw new Error('No reservation');
      }
      setStep({ kind: 'uploading', file, record, partsDone: record.partsDone, partCount: reservation.partCount });
      await sendParts({
        file,
        partSize: reservation.partSize,
        partCount: reservation.partCount,
        firstPart: record.partsDone + 1,
        signal,
        send: (part, bytes, partSignal) => sendPart(reservation.videoId, part, bytes, partSignal),
        onPart: (part) => {
          record = { ...record, partsDone: part };
          storage.writeRecord(requestId, record);
          setStep({ kind: 'uploading', file, record, partsDone: part, partCount: reservation.partCount });
        },
      });
      setStep({ kind: 'checking' });
      await completeUpload(reservation.videoId, signal);
      await storage.remove(requestId);
      setStep({ kind: 'done' });
      refreshTeaching();
    } catch (error) {
      if (isAbort(error, signal)) {
        return;
      }
      const invalid = videoInvalidReason(error);
      if (invalid !== null) {
        await storage.remove(requestId);
        setStep({ kind: 'choose', message: videoInvalidMessages[invalid] });
        refreshTeaching();
        return;
      }
      if (closingRefusals.some((refusal) => isTeachingRefusal(error, refusal))) {
        await storage.remove(requestId);
        setStep({ kind: 'closed', message: uploadFailureMessage(error) });
        refreshTeaching();
        return;
      }
      if (isTeachingRefusal(error, 'partsMissing')) {
        record = { ...record, partsDone: 0 };
        storage.writeRecord(requestId, record);
      }
      setStep({ kind: 'stopped', file, record, message: uploadFailureMessage(error) });
    }
  };

  /** Stops the conversion or the upload, aborts the server's upload and forgets the converted file. */
  const cancel = async () => {
    running.current?.abort();
    running.current = null;
    const videoId = storage.readRecord(requestId)?.reservation?.videoId ?? null;
    await storage.remove(requestId);
    setStep({ kind: 'choose', message: null });
    if (videoId !== null) {
      await abortUpload(videoId, new AbortController().signal).catch(() => undefined);
      refreshTeaching();
    }
  };

  return { step, convert, upload, cancel };
}
