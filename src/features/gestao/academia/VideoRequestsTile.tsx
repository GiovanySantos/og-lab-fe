import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../../components/Button';
import { FormDialog } from '../../../components/FormDialog';
import { ProgressBar } from '../../../components/ProgressBar';
import { TextField } from '../../../components/TextField';
import { Tile, TileTitle } from '../../../components/Tile';
import { ToastProvider } from '../../../components/Toast';
import { useToast } from '../../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import type { AdminAcademyResponse, VideoLimits, VideoRequest } from '../../academia/api/recordedCoursesContract';
import { readFailed } from '../api/adminApi';
import { ReadFailure } from '../ReadFailure';
import { academyAdminApi, academyAdminKeys, useAcademyOverview } from './academyAdminApi';
import { academyFailureMessage, academyFailureMessages } from './academyAdminErrors';
import { approvalForecast, formatDuration, requestLine, requestTitle, videoSpaceLine, videoSpacePercent } from './academyAdminText';
import { type LimitErrors, formText, limitsFormValues, optionalTextError, readLimitsForm } from './academyFormRules';

interface VideoRequestsTileProps {
  /** Grid placement only, such as the frame's slot classes. */
  readonly className?: string;
}

type TileDialog = { readonly kind: 'refuse'; readonly request: VideoRequest } | { readonly kind: 'limits'; readonly limits: VideoLimits };

/**
 * «Pedidos de vídeo» (academy v1, reading 12): each pending request, oldest first, with
 * «Recusar» (a reason is optional) and «Aprovar»; what is left of the video space once every
 * pending request is approved; the space itself («Vídeo gravado: 2,4 de 6 GB · 4h05 de aula»);
 * and «Limites», the three limits of a video. A decision is a toast; a refusal by the server
 * shows in the tile's alert, and the list is read again.
 */
export function VideoRequestsTile({ className = '' }: VideoRequestsTileProps) {
  return (
    <ToastProvider>
      <VideoRequestsTileBody className={className} />
    </ToastProvider>
  );
}

/** The tile itself; both tiles read the one `GET /admin/academy`, which the query cache shares. */
function VideoRequestsTileBody({ className }: { readonly className: string }) {
  const overview = useAcademyOverview();
  const titleId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [dialog, setDialog] = useState<TileDialog | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const failed = readFailed(overview);
  const data = overview.data;
  const approve = useMutation({
    mutationFn: (request: VideoRequest) => academyAdminApi.approveRequest(request.id),
    onMutate: () => {
      setFailure(null);
    },
    onSuccess: (approved) => {
      showToast(`Pedido aprovado: ${requestTitle(approved)}. @${approved.teacher.nickname} tem 7 dias para enviar o vídeo.`);
    },
    onError: (error) => {
      setFailure(academyFailureMessage(error));
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: academyAdminKeys.overview() });
    },
  });

  const close = () => {
    setDialog(null);
  };
  const done = (message: string) => {
    setDialog(null);
    showToast(message);
    void queryClient.invalidateQueries({ queryKey: academyAdminKeys.overview() });
  };

  const pending = data?.requests.filter((request) => request.status === 'pending') ?? [];

  return (
    <Tile tone="deep-green" labelledBy={titleId} className={className}>
      <div className="flex min-h-11 flex-wrap items-center gap-2.5">
        <TileTitle id={titleId} titleRef={headingRef}>
          Pedidos de vídeo
        </TileTitle>
        {data !== undefined && (
          <span className="inline-flex h-7 min-w-7 flex-none items-center justify-center rounded-full border border-transparent bg-plant-black/45 px-2.5 text-sm font-bold">
            {pending.length}
            <span className="sr-only">{pending.length === 1 ? ' pedido pendente' : ' pedidos pendentes'}</span>
          </span>
        )}
        <div className="ml-auto min-h-11.5">
          {data !== undefined && (
            <Button
              variant="secondary"
              onClick={() => {
                setDialog({ kind: 'limits', limits: data.limits });
              }}
            >
              Limites
            </Button>
          )}
        </div>
      </div>
      {data === undefined && !failed && (
        <p role="status" className="text-sm">
          Carregando os pedidos de vídeo…
        </p>
      )}
      {failed && (
        <ReadFailure
          key={overview.errorUpdatedAt}
          error={overview.error}
          message="Não foi possível carregar os pedidos de vídeo."
          focusRef={headingRef}
          onRetry={() => void overview.refetch()}
        />
      )}
      <p role="alert" className={failure === null ? 'sr-only' : 'rounded-[1.125rem] border border-transparent bg-alert-surface px-4 py-3 text-sm'}>
        {failure ?? ''}
      </p>
      {data !== undefined && (
        <RequestList
          data={data}
          pending={pending}
          approvingId={approve.isPending ? approve.variables.id : null}
          onApprove={(request) => {
            approve.mutate(request);
          }}
          onRefuse={(request) => {
            setFailure(null);
            setDialog({ kind: 'refuse', request });
          }}
        />
      )}
      {dialog?.kind === 'refuse' && <RefuseDialog request={dialog.request} onDone={done} onCancel={close} />}
      {dialog?.kind === 'limits' && <LimitsDialog limits={dialog.limits} onDone={done} onCancel={close} />}
    </Tile>
  );
}

interface RequestListProps {
  readonly data: AdminAcademyResponse;
  readonly pending: readonly VideoRequest[];
  readonly approvingId: string | null;
  readonly onApprove: (request: VideoRequest) => void;
  readonly onRefuse: (request: VideoRequest) => void;
}

function RequestList({ data, pending, approvingId, onApprove, onRefuse }: RequestListProps) {
  const waiting = data.requests.filter((request) => request.status === 'approved').length;
  const forecast = approvalForecast(data.space, data.requests);

  return (
    <>
      {pending.length === 0 ? (
        <p className="text-sm">Nenhum pedido esperando decisão.</p>
      ) : (
        <ul aria-label="Pedidos pendentes" className="flex min-h-0 flex-col gap-1.5 md:scroll-inside">
          {pending.map((request) => (
            <li
              key={request.id}
              className="flex flex-wrap items-center gap-2.5 rounded-[1.375rem] bg-plant-black/28 py-2.5 pr-2.5 pl-4"
            >
              <div className="flex min-w-0 flex-[1_1_14rem] flex-col">
                <span className="text-[0.9375rem] font-semibold wrap-break-word">{requestTitle(request)}</span>
                <span className="text-sm wrap-break-word">{requestLine(request)}</span>
              </div>
              <div className="flex flex-[1_0_auto] gap-2 sm:flex-none">
                <Button
                  variant="secondary"
                  aria-label={`Recusar ${requestTitle(request)}`}
                  className="flex-1 sm:flex-none"
                  onClick={() => {
                    onRefuse(request);
                  }}
                >
                  Recusar
                </Button>
                <Button
                  aria-label={`Aprovar ${requestTitle(request)}`}
                  className="flex-1 sm:flex-none"
                  onClick={() => {
                    if (approvingId === null) {
                      onApprove(request);
                    }
                  }}
                >
                  {approvingId === request.id ? 'Aprovando…' : 'Aprovar'}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {waiting > 0 && (
        <p className="text-sm">
          {waiting === 1 ? '1 pedido aprovado espera o envio do professor.' : `${String(waiting)} pedidos aprovados esperam o envio dos professores.`}
        </p>
      )}
      {forecast !== null && <p className="text-sm md:mt-auto">{forecast}</p>}
      <div className={`flex flex-col gap-2 rounded-[1.125rem] bg-plant-black/28 px-3 py-2.5 ${forecast === null ? 'md:mt-auto' : ''}`}>
        <p className="text-sm">
          <span className="font-bold">Vídeo gravado:</span> {videoSpaceLine(data.space)}
        </p>
        <ProgressBar label="Espaço de vídeo usado" percent={videoSpacePercent(data.space)} />
        {data.space.paused && (
          <p className="text-sm font-semibold">Envios pausados: o espaço de vídeo está cheio. Novos pedidos esperam até liberar espaço.</p>
        )}
        <p className="text-sm">
          Limites: {formatDuration(data.limits.maxDurationSeconds)} e {limitsFormValues(data.limits).megabytes} MB por vídeo,{' '}
          {data.limits.maxVideosPerModule} aulas por módulo.
        </p>
      </div>
    </>
  );
}

const reasonLimit = 240;

function RefuseDialog({
  request,
  onDone,
  onCancel,
}: {
  readonly request: VideoRequest;
  readonly onDone: (message: string) => void;
  readonly onCancel: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const mutation = useMutation({
    mutationFn: (reason: string | null) => academyAdminApi.refuseRequest(request.id, reason),
    onSuccess: (refused) => {
      onDone(`Pedido recusado: ${requestTitle(refused)}.`);
    },
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const reason = formText(form, 'reason');
    const error = optionalTextError(reason, reasonLimit);

    mutation.reset();
    flushSync(() => {
      setFieldError(error);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: inputRef.current, error }], fieldAlert.announceLater)) {
      return;
    }
    mutation.mutate(reason === '' ? null : reason);
  };

  return (
    <FormDialog
      title={`Recusar «${requestTitle(request)}»?`}
      submitLabel="Recusar pedido"
      pendingLabel="Recusando…"
      pending={mutation.isPending}
      error={mutation.isError ? academyFailureMessage(mutation.error) : undefined}
      errorMessages={academyFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={inputRef}
    >
      <p>{requestLine(request)}</p>
      <TextField need="optional"
        ref={inputRef}
        label="Motivo"
        name="reason"
        autoComplete="off"
        hint={`@${request.teacher.nickname} lê este motivo. Até ${String(reasonLimit)} caracteres, em uma linha.`}
        error={fieldError}
      />
    </FormDialog>
  );
}

function LimitsDialog({
  limits,
  onDone,
  onCancel,
}: {
  readonly limits: VideoLimits;
  readonly onDone: (message: string) => void;
  readonly onCancel: () => void;
}) {
  const minutesRef = useRef<HTMLInputElement>(null);
  const megabytesRef = useRef<HTMLInputElement>(null);
  const lessonsRef = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<LimitErrors>({});
  const fieldAlert = useFieldAlert();
  const values = limitsFormValues(limits);
  const mutation = useMutation({
    mutationFn: (next: VideoLimits) => academyAdminApi.setLimits(next),
    onSuccess: () => {
      onDone('Limites de vídeo salvos.');
    },
    gcTime: 0,
  });

  const submit = (form: FormData) => {
    const read = readLimitsForm(form);
    const found = 'errors' in read ? read.errors : {};

    mutation.reset();
    flushSync(() => {
      setErrors(found);
      fieldAlert.clear();
    });
    if (
      reportFirstInvalid(
        [
          { input: minutesRef.current, error: found.minutes },
          { input: megabytesRef.current, error: found.megabytes },
          { input: lessonsRef.current, error: found.lessons },
        ],
        fieldAlert.announceLater,
      ) ||
      'errors' in read
    ) {
      return;
    }
    mutation.mutate(read.limits);
  };

  return (
    <FormDialog
      title="Limites de vídeo"
      submitLabel="Salvar limites"
      pendingLabel="Salvando…"
      pending={mutation.isPending}
      error={mutation.isError ? academyFailureMessage(mutation.error) : undefined}
      errorMessages={academyFailureMessages}
      fieldAlert={fieldAlert.text}
      onSubmit={submit}
      onCancel={onCancel}
      initialFocusRef={minutesRef}
    >
      <p>Um limite menor vale só para novos pedidos e envios. O teto do espaço de vídeo não muda aqui.</p>
      <TextField need="required"
        ref={minutesRef}
        label="Duração máxima de um vídeo (minutos)"
        name="minutes"
        inputMode="numeric"
        defaultValue={values.minutes}
        hint="De 1 a 120."
        error={errors.minutes}
      />
      <TextField need="required"
        ref={megabytesRef}
        label="Tamanho máximo de um vídeo (MB)"
        name="megabytes"
        inputMode="numeric"
        defaultValue={values.megabytes}
        hint="De 10 a 1.536."
        error={errors.megabytes}
      />
      <TextField need="required"
        ref={lessonsRef}
        label="Aulas por módulo"
        name="lessons"
        inputMode="numeric"
        defaultValue={values.lessons}
        hint="De 1 a 30."
        error={errors.lessons}
      />
    </FormDialog>
  );
}
