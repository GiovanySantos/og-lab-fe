import type { DeviceFact } from './device';
import type { JournalKind } from './journal';

/**
 * Beta v1 (`contracts/beta/v1/`): the closed beta's report, as `POST /beta/reports` takes it.
 * The backend adds the account, its role names and when its session started, and groups the
 * reports by their first failure; the app never sends them.
 */
export const betaReportsPath = '/beta/reports';

export type ReportKind = 'broken' | 'confusing' | 'idea';

export const reportKinds: readonly { readonly value: ReportKind; readonly label: string }[] = [
  { value: 'broken', label: 'Algo quebrou' },
  { value: 'confusing', label: 'Fiquei confuso' },
  { value: 'idea', label: 'Tenho uma ideia' },
];

/** The most code points of the text, after trimming. */
export const maxReportText = 4000;
/** The most steps a report carries, oldest first. */
export const maxReportSteps = 80;
/** The newest step's `at` may be a day after the first one kept. */
export const maxStepAt = 86_400_000;

export interface ReportStep {
  readonly at: number;
  readonly kind: JournalKind;
  readonly text: string;
  readonly bad: boolean;
}

export interface ReportContext {
  readonly appVersion: string;
  readonly device: readonly DeviceFact[];
  readonly steps: readonly ReportStep[];
}

export interface ReportBody {
  readonly clientId: string;
  readonly kind: ReportKind;
  readonly blocked: boolean | null;
  readonly text: string;
  readonly imageId: string | null;
  readonly page: string;
  readonly context: ReportContext;
}

/** The text as the backend counts it: NFC, trimmed, in code points. */
export function reportTextLength(text: string): number {
  return Array.from(text.normalize('NFC').trim()).length;
}

/** `R-` and at least four digits (`created.json`, `repeated.json`), or `null`. */
export function parseReference(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('reference' in data)) {
    return null;
  }
  const { reference } = data;
  return typeof reference === 'string' && /^R-\d{4,}$/.test(reference) ? reference : null;
}

/** A body read back from this device's outbox, checked field by field; `null` when it is not one. */
export function parseReportBody(data: unknown): ReportBody | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const clientId = 'clientId' in data ? data.clientId : null;
  const kind = 'kind' in data ? data.kind : null;
  const blocked = 'blocked' in data ? data.blocked : undefined;
  const text = 'text' in data ? data.text : null;
  const imageId = 'imageId' in data ? data.imageId : undefined;
  const page = 'page' in data ? data.page : null;
  const context = 'context' in data ? parseContext(data.context) : null;
  const reportKind = reportKinds.find((option) => option.value === kind)?.value;

  if (
    typeof clientId !== 'string' ||
    reportKind === undefined ||
    (typeof blocked !== 'boolean' && blocked !== null) ||
    typeof text !== 'string' ||
    (typeof imageId !== 'string' && imageId !== null) ||
    typeof page !== 'string' ||
    context === null
  ) {
    return null;
  }
  return { clientId, kind: reportKind, blocked, text, imageId, page, context };
}

function parseContext(data: unknown): ReportContext | null {
  if (typeof data !== 'object' || data === null || !('appVersion' in data) || !('device' in data) || !('steps' in data)) {
    return null;
  }
  const { appVersion, device, steps } = data;
  if (typeof appVersion !== 'string' || !Array.isArray(device) || !Array.isArray(steps)) {
    return null;
  }
  const facts = device.flatMap((fact: unknown) =>
    typeof fact === 'object' && fact !== null && 'label' in fact && 'value' in fact && typeof fact.label === 'string' && typeof fact.value === 'string'
      ? [{ label: fact.label, value: fact.value }]
      : [],
  );
  const kept = steps.flatMap((step: unknown) => {
    if (typeof step !== 'object' || step === null || !('at' in step) || !('kind' in step) || !('text' in step) || !('bad' in step)) {
      return [];
    }
    const { at, kind, text, bad } = step;
    const stepKind = stepKinds.find((option) => option === kind);
    return typeof at === 'number' && stepKind !== undefined && typeof text === 'string' && typeof bad === 'boolean'
      ? [{ at, kind: stepKind, text, bad }]
      : [];
  });
  return facts.length === device.length && kept.length === steps.length ? { appVersion, device: facts, steps: kept } : null;
}

const stepKinds: readonly JournalKind[] = ['page', 'tap', 'request', 'error', 'notice', 'network', 'visibility'];
