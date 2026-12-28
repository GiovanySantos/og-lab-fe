import { useMutation } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { Tile } from '../../../components/Tile';
import { failedTitle, showErrorToast } from '../../../components/errorToast';
import { BodyState, DiaryHeader } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { useImageUrl } from '../../media/api/mediaApi';
import { noStaffAccessMessage } from '../api/adminErrors';
import { problemPath } from '../gestaoPaths';
import { TextLink } from '../../../components/TextLink';
import { Fact, FactBox, StepsBox } from './bugParts';
import { blockedSentence, formatBugInstant, similarLabel } from './bugFormat';
import { bugsApi, useOpenedReport } from './bugsApi';
import { type OpenedReport, type Problem, type ProblemRef, type ReportTriage, isBugRefusal, kindLabel } from './bugsContract';
import { bugWriteMessage } from './problemRules';
import { LinkProblemDialog, NewProblemDialog } from './triageDialogs';

interface BugReportDetailProps {
  readonly reportId: string | undefined;
  /** The list's address, view and filters kept: «‹ Relatos» below `md`. */
  readonly backTo: string;
  /** The view's list is being read, and nothing is open yet. */
  readonly listLoading: boolean;
  /** Below `md` the report is a screen of its own, with «Relatos» to go back. */
  readonly standalone: boolean;
  /** After a triage: the lists read again and the toast says what changed. */
  readonly onTriaged: (report: OpenedReport, message: string) => void;
  /** A refusal that means the report is gone: the lists read again. */
  readonly onGone: () => void;
  readonly className?: string;
}

/** The fixed note of every report (owner, 2026-12-28): a report is only a report. */
export const reportOnlyNote = 'Relato é só relato: não abre conversa e ninguém responde a quem enviou. Apagado em 180 dias.';

/**
 * An opened report: what the tester wrote and the image they attached, where it happened (the
 * page, the fingerprint, the app's version), the device, the last steps the app kept (the bad ones
 * marked), the account as the server read it, and the triage: the problem it is linked to, or the
 * suggestion of the reports with the same fingerprint, «Ligar a outro problema», «Criar problema
 * novo» and «Descartar». Nothing here writes to the tester.
 */
export function BugReportDetail({ reportId, backTo, listLoading, standalone, onTriaged, onGone, className = '' }: BugReportDetailProps) {
  const titleId = useId();
  const opened = useOpenedReport(reportId);
  const back = standalone ? { to: backTo, label: 'Relatos' } : undefined;
  const report = opened.data;

  return (
    <Tile tone="dark" labelledBy={titleId} className={`overflow-hidden ${className}`}>
      {report !== undefined ? (
        <LoadedReport key={report.id} report={report} titleId={titleId} back={back} onTriaged={onTriaged} onGone={onGone} />
      ) : (
        <>
          <DiaryHeader titleId={titleId} title="Relato" back={back} />
          {reportId === undefined && !listLoading ? (
            <BodyState icon={<DiaryIcon name="flag" />} title="Nada para triar." hint="Escolha um relato na lista." />
          ) : opened.isError ? (
            isBugRefusal(opened.error, 'notFound') ? (
              <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Este relato não existe mais." hint="Ele pode ter sido apagado depois de 180 dias." />
            ) : isBugRefusal(opened.error, 'forbidden') ? (
              <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={noStaffAccessMessage} />
            ) : (
              <BodyState role="alert" icon={<DiaryIcon name="alert" />} title="Não foi possível abrir o relato." hint="Tente de novo em alguns segundos.">
                <Button
                  variant="secondary"
                  onClick={() => {
                    void opened.refetch();
                  }}
                >
                  Tentar novamente
                </Button>
              </BodyState>
            )
          ) : (
            <BodyState role="status" icon={<DiaryIcon name="flag" />} title="Carregando relato…" />
          )}
        </>
      )}
    </Tile>
  );
}

interface LoadedReportProps {
  readonly report: OpenedReport;
  readonly titleId: string;
  readonly back: { readonly to: string; readonly label: string } | undefined;
  readonly onTriaged: (report: OpenedReport, message: string) => void;
  readonly onGone: () => void;
}

function LoadedReport({ report, titleId, back, onTriaged, onGone }: LoadedReportProps) {
  const [dialog, setDialog] = useState<'link' | 'create' | null>(null);
  const close = () => {
    setDialog(null);
  };
  const linkedMessage = (linked: OpenedReport) => `${linked.reference} ligado a ${linked.problem?.reference ?? 'um problema'}.`;
  const blocked = blockedSentence(report.blocked);

  return (
    <>
      <DiaryHeader titleId={titleId} title={`${report.reference} · ${kindLabel(report.kind)}`} back={back} />
      <div className="flex flex-col gap-5 md:min-h-0 md:flex-1 md:scroll-inside md:pr-1 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-col gap-4">
          <p className="text-sm">
            {blocked !== null && `${blocked} · `}
            <time dateTime={report.createdAt}>{formatBugInstant(report.createdAt)}</time>
          </p>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <p className="min-w-0 flex-1 rounded-[1.375rem] bg-plant-black/28 px-4 py-3 whitespace-pre-line wrap-anywhere">{report.text}</p>
            {report.imageId !== null && <ReportImage id={report.imageId} reference={report.reference} />}
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <FactBox title="Onde">
              <Fact label="Página">{report.page}</Fact>
              <Fact label="Impressão digital">{report.fingerprint}</Fact>
              <Fact label="Versão do app">{report.context.appVersion}</Fact>
            </FactBox>
            <FactBox title="Aparelho">
              {report.context.device.length === 0 ? (
                <Fact label="Aparelho">não informado</Fact>
              ) : (
                report.context.device.map((fact) => (
                  <Fact key={fact.label} label={fact.label}>
                    {fact.value}
                  </Fact>
                ))
              )}
            </FactBox>
          </div>
          <StepsBox title={`Últimos passos (${String(report.context.steps.length)} guardados)`} steps={report.context.steps} />
        </div>
        <div className="flex min-w-0 flex-col gap-5 lg:border-l lg:border-off-white/14 lg:pl-6">
          <TriagePanel
            report={report}
            onTriaged={onTriaged}
            onGone={onGone}
            onLinkOther={() => {
              setDialog('link');
            }}
            onCreate={() => {
              setDialog('create');
            }}
          />
          <section aria-label="Conta" className="flex flex-col gap-1 text-sm">
            <h3 className="text-green-gray">Conta</h3>
            {report.account === null ? (
              <p>Enviado sem conta</p>
            ) : (
              <>
                <p className="text-base">@{report.account.nickname}</p>
                <p>
                  {report.account.roles.length === 0 ? 'sem cargo' : report.account.roles.join(', ')} · sessão aberta em{' '}
                  <time dateTime={report.account.sessionStartedAt}>{formatBugInstant(report.account.sessionStartedAt)}</time>
                </p>
              </>
            )}
          </section>
          <p className="text-sm">{reportOnlyNote}</p>
        </div>
      </div>
      {dialog === 'link' && (
        <LinkProblemDialog
          report={report}
          onCancel={close}
          onLinked={(linked) => {
            close();
            onTriaged(linked, linkedMessage(linked));
          }}
        />
      )}
      {dialog === 'create' && (
        <NewProblemDialog
          report={report}
          onCancel={close}
          onCreated={(problem: Problem, linked) => {
            close();
            onTriaged(
              linked ?? report,
              linked === undefined ? `${problem.reference} criado. Ligue ${report.reference} a ele de novo.` : `${problem.reference} criado e ${report.reference} ligado a ele.`,
            );
          }}
        />
      )}
    </>
  );
}

/** The attached image as a thumbnail beside the text, a link that opens it whole in a new tab. */
function ReportImage({ id, reference }: { readonly id: string; readonly reference: string }) {
  const url = useImageUrl(id);

  return url === null ? (
    <p className="grid h-28 w-full place-items-center rounded-[1.375rem] bg-plant-black/45 text-sm sm:w-36">Carregando imagem…</p>
  ) : (
    <a href={url} target="_blank" rel="noreferrer" className="flex-none self-start">
      <img src={url} alt={`Imagem anexada ao ${reference} (abrir)`} className="h-28 w-full rounded-[1.375rem] object-cover sm:w-36" />
    </a>
  );
}

interface TriagePanelProps {
  readonly report: OpenedReport;
  readonly onTriaged: (report: OpenedReport, message: string) => void;
  readonly onGone: () => void;
  readonly onLinkOther: () => void;
  readonly onCreate: () => void;
}

function problemLink(problem: ProblemRef) {
  return <TextLink to={problemPath(problem.id)}>{`${problem.reference} «${problem.title}»`}</TextLink>;
}

/**
 * Where the triage put the report, and what can move it: a linked report can be unlinked, a
 * dismissed one brought back; an untriaged one offers the suggestion first. A refusal is the
 * error toast; a report gone reads the lists again.
 */
function TriagePanel({ report, onTriaged, onGone, onLinkOther, onCreate }: TriagePanelProps) {
  const triage = useMutation({
    mutationFn: (to: ReportTriage) => bugsApi.triage(report.id, to),
    onSuccess: (triaged, to) => {
      onTriaged(
        triaged,
        to.to === 'dismissed'
          ? `${triaged.reference} descartado.`
          : to.to === 'untriaged'
            ? `${triaged.reference} voltou para «Sem problema».`
            : `${triaged.reference} ligado a ${triaged.problem?.reference ?? 'um problema'}.`,
      );
    },
    onError: (error) => {
      showErrorToast({ title: failedTitle, detail: bugWriteMessage(error) });
      if (isBugRefusal(error, 'notFound')) {
        onGone();
      }
    },
  });
  const run = (to: ReportTriage) => {
    if (!triage.isPending) {
      triage.mutate(to);
    }
  };
  const busyLabel = (label: string, kind: ReportTriage['to'], pendingText: string) =>
    triage.isPending && triage.variables.to === kind ? pendingText : label;

  const full = 'w-full justify-center';

  return (
    <section aria-label="Triagem" className="flex flex-col gap-2.5">
      <h3 className="sr-only">Triagem</h3>
      {report.problem !== null ? (
        <>
          <div className="flex flex-col gap-1 rounded-[1.375rem] bg-plant-black/28 px-4 py-3 text-sm">
            <p className="font-semibold">Ligado a um problema</p>
            <p>{problemLink(report.problem)}</p>
          </div>
          <Button variant="secondary" className={full} onClick={onLinkOther}>
            Ligar a outro problema
          </Button>
          <Button variant="secondary" className={full} onClick={() => { run({ to: 'untriaged' }); }}>
            {busyLabel('Desligar', 'untriaged', 'Desligando…')}
          </Button>
        </>
      ) : report.dismissed ? (
        <>
          <p className="rounded-[1.375rem] bg-plant-black/28 px-4 py-3 text-sm">Descartado: não é bug, ou repete outro relato.</p>
          <Button variant="secondary" className={full} onClick={() => { run({ to: 'untriaged' }); }}>
            {busyLabel('Voltar para «Sem problema»', 'untriaged', 'Voltando…')}
          </Button>
        </>
      ) : (
        <>
          {report.suggestion !== null ? (
            <div className="flex flex-col gap-2.5 rounded-[1.375rem] border border-og-gold/45 bg-plant-black/28 p-3 text-sm">
              <p className="font-semibold text-og-gold">{report.similarCount > 0 ? similarLabel(report.similarCount) : 'Mesma impressão digital'}</p>
              <p>Mesma impressão digital, já ligados a {problemLink(report.suggestion)}</p>
              <Button className={full} onClick={() => { run({ to: 'problem', problemId: report.suggestion?.id ?? '' }); }}>
                {busyLabel(`Ligar a ${report.suggestion.reference}`, 'problem', 'Ligando…')}
              </Button>
            </div>
          ) : (
            <p className="rounded-[1.375rem] bg-plant-black/28 px-4 py-3 text-sm">
              {report.similarCount > 0 ? `${similarLabel(report.similarCount)}, ainda sem problema.` : 'Nenhum relato parecido ligado a um problema.'}
            </p>
          )}
          <Button variant="secondary" className={full} onClick={onLinkOther}>
            {report.suggestion !== null ? 'Ligar a outro problema' : 'Ligar a um problema'}
          </Button>
          <Button variant="secondary" className={full} onClick={onCreate}>
            Criar problema novo
          </Button>
          <Button variant="secondary" className={full} onClick={() => { run({ to: 'dismissed' }); }}>
            {busyLabel('Descartar (não é bug, repetido)', 'dismissed', 'Descartando…')}
          </Button>
        </>
      )}
    </section>
  );
}
