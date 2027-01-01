import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { Button } from '../../../../components/Button';
import { ConfirmDialog } from '../../../../components/ConfirmDialog';
import { Tile, TileEmptyState, TileTitle } from '../../../../components/Tile';
import type { VideoRequest } from '../../api/recordedCoursesContract';
import { canCancel, requestNote, statusLabels, videoStateLabels } from './requestText';
import { cancelVideoRequest, teachingKeys } from './teachingApi';
import { useUploadServices } from './uploadServices';
import { formatBytes, formatDuration } from './videoRules';

interface RequestsTileProps {
  readonly requests: readonly VideoRequest[];
  /** The request whose upload is open beside the list. */
  readonly selectedId: string | null;
  /** `null` on a phone, where nothing is sent (desktop only in v1). */
  readonly onUpload: ((request: VideoRequest) => void) | null;
  readonly className?: string;
}

const chipFills: Readonly<Record<VideoRequest['status'], string>> = {
  pending: 'bg-plant-black/45',
  approved: 'bg-success-green text-plant-black',
  refused: 'bg-alert-surface',
  expired: 'bg-plant-black/45',
  uploaded: 'bg-tile-green',
  cancelled: 'bg-plant-black/45',
};

const cancelFailure = 'Não foi possível cancelar o pedido. Tente de novo em instantes.';

/** «Seus pedidos»: every request of the teacher, with its status, reason, deadline and video. */
export function RequestsTile({ requests, selectedId, onUpload, className = '' }: RequestsTileProps) {
  const titleId = useId();
  const queryClient = useQueryClient();
  const { storage } = useUploadServices();
  const [cancelling, setCancelling] = useState<VideoRequest | null>(null);
  const mutation = useMutation({
    mutationFn: (id: string) => cancelVideoRequest(id, new AbortController().signal),
    onSuccess: (_data, id) => {
      setCancelling(null);
      // The converted video of a cancelled request has nowhere to go.
      void storage.remove(id);
      void queryClient.invalidateQueries({ queryKey: teachingKeys.teaching });
    },
  });

  return (
    <Tile tone="dark" labelledBy={titleId} className={className}>
      <TileTitle id={titleId}>Seus pedidos</TileTitle>
      {requests.length === 0 ? (
        <TileEmptyState
          icon={<span className="text-lg">▶</span>}
          title="Nenhum pedido ainda."
          hint="Peça sua primeira aula no formulário ao lado."
        />
      ) : (
        <ul className="flex min-h-0 flex-col gap-2 overflow-y-auto">
          {requests.map((request) => {
            const selected = request.id === selectedId;
            const note = requestNote(request);
            return (
              <li
                key={request.id}
                aria-current={selected ? 'true' : undefined}
                className={`flex flex-col gap-1.5 rounded-[1.375rem] border border-transparent px-4 py-3 ${selected ? 'bg-off-white/14 forced-colors:border-[Highlight]' : 'bg-plant-black/28'}`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 flex-1 font-semibold wrap-break-word">
                    {request.lessonNumber} · {request.title}
                  </p>
                  <span className={`inline-flex h-7 items-center rounded-full px-2.5 text-sm font-bold ${chipFills[request.status]}`}>
                    {statusLabels[request.status]}
                  </span>
                </div>
                <p className="text-sm text-green-gray">
                  {request.courseTitle} › {request.moduleTitle} · {formatDuration(request.durationSeconds)} · cerca de{' '}
                  {formatBytes(request.sizeBytes)}
                  {request.videoState === null ? '' : ` · ${videoStateLabels[request.videoState]}`}
                </p>
                {note !== null && <p className="text-sm wrap-break-word">{note}</p>}
                {(canCancel(request) || (request.status === 'approved' && onUpload !== null)) && (
                  <div className="flex flex-wrap gap-2">
                    {request.status === 'approved' && onUpload !== null && (
                      <Button
                        onClick={() => {
                          onUpload(request);
                        }}
                      >
                        {request.videoState === 'uploading' ? 'Continuar envio' : 'Enviar vídeo'}
                      </Button>
                    )}
                    {canCancel(request) && (
                      <Button
                        variant="secondary"
                        onClick={() => {
                          mutation.reset();
                          setCancelling(request);
                        }}
                      >
                        Cancelar pedido
                      </Button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {cancelling !== null && (
        <ConfirmDialog
          title={`Cancelar o pedido «${cancelling.title}»?`}
          message="O pedido sai da fila e, se já estava aprovado, a aula em rascunho e qualquer envio são apagados."
          confirmLabel="Cancelar pedido"
          pendingLabel="Cancelando…"
          cancelLabel="Manter pedido"
          tone="danger"
          pending={mutation.isPending}
          error={mutation.isError ? cancelFailure : undefined}
          errorMessages={[cancelFailure]}
          onConfirm={() => {
            mutation.mutate(cancelling.id);
          }}
          onCancel={() => {
            setCancelling(null);
          }}
        />
      )}
    </Tile>
  );
}
