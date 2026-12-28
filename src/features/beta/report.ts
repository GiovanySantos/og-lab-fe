import { type ReportBody, type ReportKind, type ReportStep, maxReportSteps, maxStepAt } from './betaContract';
import type { DeviceFact } from './device';
import type { JournalEntry } from './journal';

/**
 * The journal's steps as beta v1 takes them: the newest 80, oldest first, each `at` the
 * milliseconds since the first one kept, within a day.
 */
export function reportSteps(entries: readonly JournalEntry[]): readonly ReportStep[] {
  const kept = entries.slice(-maxReportSteps);
  const first = kept[0]?.time ?? 0;
  return kept.map(({ time, kind, text, bad }) => ({
    at: Math.min(maxStepAt, Math.max(0, Math.round(time - first))),
    kind,
    text,
    bad,
  }));
}

/** The page's path without query string or fragment, cut to the contract's 200 characters. */
export function reportPage(pathname: string): string {
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return /^\/[A-Za-z0-9\-._~/%@:+]{0,199}$/.test(path) ? path : '/';
}

export interface ReportInput {
  readonly clientId: string;
  readonly kind: ReportKind;
  readonly blocked: boolean | null;
  readonly text: string;
  readonly imageId: string | null;
  readonly pathname: string;
  readonly appVersion: string;
  readonly device: readonly DeviceFact[];
  readonly entries: readonly JournalEntry[];
}

export function buildReport(input: ReportInput): ReportBody {
  return {
    clientId: input.clientId,
    kind: input.kind,
    blocked: input.blocked,
    text: input.text.normalize('NFC').trim(),
    imageId: input.imageId,
    page: reportPage(input.pathname),
    context: { appVersion: input.appVersion, device: input.device.slice(0, 20), steps: reportSteps(input.entries) },
  };
}

const kindNames: Readonly<Record<ReportKind, string>> = {
  broken: 'Algo quebrou',
  confusing: 'Fiquei confuso',
  idea: 'Tenho uma ideia',
};

/** The report as plain text, for «Copiar relato» when it cannot be sent. */
export function reportAsText(report: ReportBody): string {
  const blocked = report.blocked === null ? '' : report.blocked ? ' · travou' : ' · deu para seguir';
  return [
    `Relato do beta (${report.clientId})`,
    `${kindNames[report.kind]}${blocked} · ${report.page} · versão ${report.context.appVersion}`,
    '',
    report.text,
    '',
    ...report.context.device.map((fact) => `${fact.label}: ${fact.value}`),
    '',
    ...report.context.steps.map((step) => `+${String(Math.round(step.at / 1000))} s ${step.kind}${step.bad ? ' (falha)' : ''}: ${step.text}`),
  ].join('\n');
}
