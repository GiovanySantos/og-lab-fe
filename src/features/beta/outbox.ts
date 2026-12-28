import { deliverReport, tokenForReport } from './betaApi';
import { type ReportBody, parseReportBody } from './betaContract';

/**
 * The reports that could not reach og-lab-be yet, kept in this browser's `localStorage` so they
 * go once the connection is back, even after the app was closed (docs/specs/beta.md). Each keeps
 * its `clientId`, so a send that did arrive while its answer was lost stores nothing twice.
 */
export const outboxKey = 'oglab.beta.outbox';
/** Beyond this the oldest is dropped: a broken device must not fill its storage with reports. */
export const outboxLimit = 10;

export type OutboxStorage = Pick<Storage, 'getItem' | 'setItem'>;

export function readOutbox(storage: OutboxStorage | null): readonly ReportBody[] {
  try {
    const kept: unknown = JSON.parse(storage?.getItem(outboxKey) ?? '[]');
    return Array.isArray(kept) ? kept.flatMap((entry: unknown) => parseReportBody(entry) ?? []) : [];
  } catch {
    return [];
  }
}

function write(storage: OutboxStorage | null, reports: readonly ReportBody[]): boolean {
  try {
    storage?.setItem(outboxKey, JSON.stringify(reports.slice(-outboxLimit)));
    return storage !== null;
  } catch {
    return false;
  }
}

/** Keeps `report` (replacing one of the same id); `false` when this browser cannot keep it. */
export function keepInOutbox(storage: OutboxStorage | null, report: ReportBody): boolean {
  return write(storage, [...readOutbox(storage).filter((entry) => entry.clientId !== report.clientId), report]);
}

export function dropFromOutbox(storage: OutboxStorage | null, clientId: string): void {
  write(
    storage,
    readOutbox(storage).filter((entry) => entry.clientId !== clientId),
  );
}

/** `localStorage`, or `null` when the browser blocks it. */
export function outboxStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/** How often the outbox is tried again while it holds a report. */
export const outboxRetryMs = 60_000;

/** Sends what waits in the outbox, oldest first, and drops each report og-lab-be took or refused for good. */
export async function flushOutbox(storage: OutboxStorage | null, deliver = deliverReport, token = tokenForReport): Promise<number> {
  const waiting = readOutbox(storage);
  if (waiting.length === 0) {
    return 0;
  }
  const bearer = await token();
  for (const report of waiting) {
    const result = await deliver(report, bearer);
    if (result.kind === 'retry') {
      break;
    }
    dropFromOutbox(storage, report.clientId);
  }
  return readOutbox(storage).length;
}
