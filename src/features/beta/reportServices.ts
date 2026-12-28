import { uploadImage } from '../media/api/mediaApi';
import { mediaLimits } from '../media/api/mediaContract';
import { reduceImage } from '../media/reduceImage';
import { type SendResult, deliverReport, tokenForReport } from './betaApi';
import type { ReportBody } from './betaContract';
import { type DeviceFact, appVersionOf, deviceFacts } from './device';
import { keepInOutbox, outboxStorage } from './outbox';

/** What the dialog needs from outside, injected so the tests can stand in for it. */
export interface ReportServices {
  readonly token: () => Promise<string | null>;
  readonly upload: (image: Blob) => Promise<string>;
  readonly reduce: (file: Blob) => Promise<Blob>;
  readonly deliver: (body: ReportBody, token: string | null) => Promise<SendResult>;
  readonly keep: (body: ReportBody) => boolean;
  readonly newId: () => string;
  readonly copy: (text: string) => Promise<void>;
  readonly facts: () => readonly DeviceFact[];
  readonly appVersion: () => string;
}

export const browserReportServices: ReportServices = {
  token: () => tokenForReport(),
  upload: async (image) => (await uploadImage('message', image)).id,
  reduce: (file) => reduceImage(file, mediaLimits.reduceTo.message, mediaLimits.maxBytes.message),
  deliver: (body, token) => deliverReport(body, token),
  keep: (body) => keepInOutbox(outboxStorage(), body),
  newId: () => crypto.randomUUID(),
  copy: (text) => navigator.clipboard.writeText(text),
  facts: () => deviceFacts(window),
  appVersion: () => appVersionOf(document),
};
