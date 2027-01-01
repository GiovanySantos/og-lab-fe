import { useId, useRef, useState } from 'react';

import { Button } from '../../../../components/Button';
import { ConfirmDialog } from '../../../../components/ConfirmDialog';
import { ProgressBar } from '../../../../components/ProgressBar';
import { useErrorToast } from '../../../../components/errorToast';
import type { VideoRequest } from '../../api/recordedCoursesContract';
import { useUploadServices } from './uploadServices';
import { elsewhereMessage, useVideoUpload } from './useVideoUpload';
import { VideoPreview } from './VideoPreview';
import { formatBytes, formatDuration } from './videoRules';

interface UploadPanelProps {
  readonly request: VideoRequest;
  readonly titleId: string;
  /** Back to the request form. */
  readonly onClose: () => void;
}

const stayMessage = 'Não feche esta aba nem o navegador até o fim.';

/**
 * «Enviar vídeo» of an approved request (desktop only): the teacher picks the same video, the
 * browser converts it (with its progress and the warning not to close the tab), the preview shows
 * the result in the lesson player's look, and the parts go up with a bar, resumable after a
 * reload. The key is the request's id, so another request starts afresh.
 */
export function UploadPanel({ request, titleId, onClose }: UploadPanelProps) {
  const services = useUploadServices();
  const { step, convert, upload, cancel } = useVideoUpload(request, services);
  const inputId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirming, setConfirming] = useState(false);
  const failure = step.kind === 'choose' || step.kind === 'stopped' || step.kind === 'closed' ? step.message : null;
  // The note about an upload left in another browser is not a failure: no error toast for it.
  useErrorToast(failure === null || failure === elsewhereMessage ? undefined : failure, 'Envio não concluído');

  const running = step.kind === 'converting' || step.kind === 'uploading' || step.kind === 'checking';

  return (
    <>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} tabIndex={-1} className="text-card-title font-bold wrap-break-word">
            Enviar vídeo: {request.title}
          </h2>
          <p className="text-sm">
            {request.courseTitle} › {request.moduleTitle} · aula {request.lessonNumber} ·{' '}
            {formatDuration(request.durationSeconds)}
          </p>
        </div>
        {!running && (
          <Button variant="secondary" onClick={onClose}>
            Voltar
          </Button>
        )}
      </div>

      {step.kind === 'loading' && <p role="status">Procurando um vídeo já convertido neste computador…</p>}

      {step.kind === 'choose' && (
        <div className="flex flex-col gap-2.5">
          <p>
            Escolha o mesmo vídeo do pedido. O navegador converte o vídeo para 720p antes de enviar, sem copiar os dados
            do arquivo original.
          </p>
          {step.message !== null && (
            <p role="alert" className="rounded-[1.375rem] bg-alert-surface px-4 py-2.5 text-off-white">
              {step.message}
            </p>
          )}
          <label htmlFor={inputId} className="font-semibold">
            Vídeo da aula
          </label>
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept="video/*"
            className="min-h-11 rounded-[1.375rem] bg-plant-black/30 px-4 py-2.5 file:mr-3 file:rounded-full file:border-0 file:bg-off-white file:px-3 file:py-1 file:font-semibold file:text-plant-black"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file !== undefined) {
                void convert(file);
              }
            }}
          />
        </div>
      )}

      {step.kind === 'converting' && (
        <div className="flex flex-col gap-2.5">
          <p role="status" className="font-semibold">
            Convertendo o vídeo: {Math.floor(step.fraction * 100)}%
          </p>
          <ProgressBar label="Conversão do vídeo" percent={Math.floor(step.fraction * 100)} />
          <p>{stayMessage} A conversão usa o computador e pode levar alguns minutos.</p>
          <div>
            <Button variant="secondary" onClick={() => void cancel()}>
              Parar conversão
            </Button>
          </div>
        </div>
      )}

      {(step.kind === 'ready' || step.kind === 'uploading' || step.kind === 'stopped') && (
        <div className="flex min-h-0 flex-col gap-2.5">
          <VideoPreview file={step.file} label={`Prévia de ${request.title}`} />
          <p className="text-sm">
            Convertido: {String(step.record.converted.width)} × {String(step.record.converted.height)} ·{' '}
            {formatDuration(step.record.converted.durationSeconds)} · {formatBytes(step.record.converted.sizeBytes)}
          </p>
          {step.kind === 'ready' && (
            <div className="flex flex-wrap gap-2.5">
              <Button onClick={() => void upload(step.file, step.record)}>Enviar aula</Button>
              <Button variant="secondary" onClick={() => void cancel()}>
                Escolher outro vídeo
              </Button>
            </div>
          )}
          {step.kind === 'uploading' && (
            <>
              <p role="status" className="font-semibold">
                {step.partCount === 0
                  ? 'Reservando o espaço do vídeo…'
                  : `Enviando: parte ${String(Math.min(step.partsDone + 1, step.partCount))} de ${String(step.partCount)}`}
              </p>
              <ProgressBar
                label="Envio do vídeo"
                percent={step.partCount === 0 ? 0 : Math.floor((step.partsDone / step.partCount) * 100)}
              />
              <p>{stayMessage} Se a conexão cair, o envio continua de onde parou.</p>
              <div>
                <Button
                  variant="danger"
                  onClick={() => {
                    setConfirming(true);
                  }}
                >
                  Cancelar envio
                </Button>
              </div>
            </>
          )}
          {step.kind === 'stopped' && (
            <>
              <p role="alert" className="rounded-[1.375rem] bg-alert-surface px-4 py-2.5 text-off-white">
                {step.message}
              </p>
              <div className="flex flex-wrap gap-2.5">
                <Button onClick={() => void upload(step.file, step.record)}>Continuar envio</Button>
                <Button
                  variant="danger"
                  onClick={() => {
                    setConfirming(true);
                  }}
                >
                  Cancelar envio
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {step.kind === 'checking' && (
        <p role="status" className="font-semibold">
          Conferindo o vídeo no servidor…
        </p>
      )}

      {step.kind === 'done' && (
        <div className="flex flex-col gap-2.5">
          <p role="status" className="font-semibold">
            Aula enviada. O vídeo está pronto e aparece no curso quando ele for publicado.
          </p>
          <div>
            <Button onClick={onClose}>Pedir outra aula</Button>
          </div>
        </div>
      )}

      {step.kind === 'closed' && (
        <p role="alert" className="rounded-[1.375rem] bg-alert-surface px-4 py-2.5 text-off-white">
          {step.message}
        </p>
      )}

      {confirming && (
        <ConfirmDialog
          title="Cancelar o envio deste vídeo?"
          message="As partes já enviadas são apagadas e o vídeo convertido sai deste computador. O pedido continua aprovado até o prazo."
          confirmLabel="Cancelar envio"
          pendingLabel="Cancelando…"
          cancelLabel="Continuar enviando"
          tone="danger"
          onConfirm={() => {
            setConfirming(false);
            void cancel();
          }}
          onCancel={() => {
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}
