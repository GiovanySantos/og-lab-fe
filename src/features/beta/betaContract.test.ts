import { describe, expect, it } from 'vitest';

import created from '../../../contracts/beta/v1/created.json';
import repeated from '../../../contracts/beta/v1/repeated.json';
import request from '../../../contracts/beta/v1/report.request.json';
import { parseReference, parseReportBody, reportTextLength } from './betaContract';

describe('beta v1', () => {
  it('reads the contract’s request back as a report', () => {
    const body = parseReportBody(request.body);
    expect(body).toEqual(request.body);
  });

  it('refuses anything off the request’s shape', () => {
    const { context } = request.body;
    expect(parseReportBody(null)).toBeNull();
    expect(parseReportBody({ ...request.body, kind: 'bug' })).toBeNull();
    expect(parseReportBody({ ...request.body, blocked: 'yes' })).toBeNull();
    expect(parseReportBody({ ...request.body, imageId: 3 })).toBeNull();
    expect(parseReportBody({ ...request.body, clientId: undefined })).toBeNull();
    expect(parseReportBody({ ...request.body, context: null })).toBeNull();
    expect(parseReportBody({ ...request.body, context: { ...context, device: 'x' } })).toBeNull();
    expect(parseReportBody({ ...request.body, context: { ...context, device: [{ label: 1 }] } })).toBeNull();
    expect(parseReportBody({ ...request.body, context: { ...context, steps: [{ at: 1, kind: 'jump', text: '', bad: false }] } })).toBeNull();
    expect(parseReportBody({ ...request.body, context: { ...context, steps: [null] } })).toBeNull();
    expect(parseReportBody({ ...request.body, context: { appVersion: 'x', device: [] } })).toBeNull();
  });

  it('reads the reference of a stored report, and nothing else', () => {
    expect(parseReference(created.body)).toBe('R-0042');
    expect(parseReference(repeated.body)).toBe(repeated.body.reference);
    expect(parseReference({ reference: '42' })).toBeNull();
    expect(parseReference({})).toBeNull();
    expect(parseReference(null)).toBeNull();
  });

  it('counts the text as the backend does', () => {
    expect(reportTextLength('  ação 🌱 ')).toBe(6);
  });
});
