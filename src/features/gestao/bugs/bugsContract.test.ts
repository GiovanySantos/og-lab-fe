import { describe, expect, it } from 'vitest';

import forbidden from '../../../../contracts/beta/v1/triage-forbidden.json';
import invalidInput from '../../../../contracts/beta/v1/triage-invalid-input.json';
import notFound from '../../../../contracts/beta/v1/triage-not-found.json';
import problemRequest from '../../../../contracts/beta/v1/problem.request.json';
import problemCreated from '../../../../contracts/beta/v1/triage-problem.created.json';
import problemDefault from '../../../../contracts/beta/v1/triage-problem.default.json';
import problemSaved from '../../../../contracts/beta/v1/triage-problem.saved.json';
import problemsDefault from '../../../../contracts/beta/v1/triage-problems.default.json';
import problemsEmpty from '../../../../contracts/beta/v1/triage-problems.empty.json';
import reportDefault from '../../../../contracts/beta/v1/triage-report.default.json';
import reportLinked from '../../../../contracts/beta/v1/triage-report.linked.json';
import reportsDefault from '../../../../contracts/beta/v1/triage-reports.default.json';
import reportsEmpty from '../../../../contracts/beta/v1/triage-reports.empty.json';
import summary from '../../../../contracts/beta/v1/triage-summary.default.json';
import triageRequest from '../../../../contracts/beta/v1/triage.request.json';
import { HttpError } from '../../../lib/httpErrors';
import { areaOfPage, blockedSentence, formatStepAt, reportByline, reportHeadline, reportsLabel, similarLabel, untriagedLabel } from './bugFormat';
import {
  BugsContractError,
  type ReportTriage,
  blockedLabel,
  isBugRefusal,
  kindLabel,
  parseOpenedReportBody,
  parseProblemBody,
  parseProblemDetail,
  parseProblems,
  parseTriageList,
  parseTriageSummary,
  problemGroup,
} from './bugsContract';
import { withParams } from './bugFilters';
import { blankProblem, bugWriteMessage, bugWriteMessages, readProblemForm } from './problemRules';

const listEntry = reportsDefault.body.reports[0];
const opened = reportDefault.body.report;
const problem = problemsDefault.body.problems[0];

function formOf(values: Readonly<Record<string, string>>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(values)) {
    form.set(key, value);
  }
  return form;
}

describe('beta v1, triage', () => {
  it('reads every answer of the contract as it is', () => {
    expect(parseTriageSummary(summary.body)).toBe(5);
    expect(parseTriageList(reportsDefault.body)).toEqual(reportsDefault.body);
    expect(parseTriageList(reportsEmpty.body)).toEqual(reportsEmpty.body);
    expect(parseOpenedReportBody(reportDefault.body)).toEqual(opened);
    expect(parseOpenedReportBody(reportLinked.body)).toEqual(reportLinked.body.report);
    expect(parseProblems(problemsDefault.body)).toEqual(problemsDefault.body.problems);
    expect(parseProblems(problemsEmpty.body)).toEqual([]);
    expect(parseProblemDetail(problemDefault.body)).toEqual(problemDefault.body);
    expect(parseProblemBody(problemCreated.body)).toEqual(problemCreated.body.problem);
    expect(parseProblemBody(problemSaved.body)).toEqual(problemSaved.body.problem);
  });

  it('sends the requests of the contract', () => {
    const triage: ReportTriage = { to: 'problem', problemId: triageRequest.body.problemId };
    expect(triage).toEqual(triageRequest.body);
    const read = readProblemForm(formOf(problemRequest.body), blankProblem);
    expect(read).toEqual({ fields: problemRequest.body, errors: {} });
  });

  it('refuses answers off the contract', () => {
    const bad: readonly (() => unknown)[] = [
      () => parseTriageSummary({ untriaged: -1 }),
      () => parseTriageSummary({ untriaged: 1.5 }),
      () => parseTriageSummary(null),
      () => parseTriageList({ counts: { untriaged: 0 }, reports: [] }),
      () => parseTriageList({ ...reportsDefault.body, reports: null }),
      () => parseTriageList({ ...reportsDefault.body, reports: [{ ...listEntry, kind: 'bug' }] }),
      () => parseTriageList({ ...reportsDefault.body, reports: [{ ...listEntry, blocked: 'yes' }] }),
      () => parseTriageList({ ...reportsDefault.body, reports: [{ ...listEntry, id: 1 }] }),
      () => parseTriageList({ ...reportsDefault.body, reports: [{ ...listEntry, withAccount: 'yes' }] }),
      () => parseTriageList({ ...reportsDefault.body, reports: [{ ...listEntry, problem: { id: 'x' } }] }),
      () => parseTriageList({ ...reportsDefault.body, reports: [{ ...listEntry, extra: true }] }),
      () => parseOpenedReportBody({ report: listEntry }),
      () => parseOpenedReportBody({ report: { ...opened, context: null } }),
      () => parseOpenedReportBody({ report: { ...opened, account: { nickname: 'daniel' } } }),
      () => parseOpenedReportBody({ report: { ...opened, account: { ...opened.account, roles: [1] } } }),
      () => parseOpenedReportBody(null),
      () => parseProblems({ problems: [{ ...problem, layer: 'cloud' }] }),
      () => parseProblems({ problems: [{ ...problem, status: 'done' }] }),
      () => parseProblems({ problems: [{ ...problem, reportCount: undefined }] }),
      () => parseProblems({}),
      () => parseProblemDetail({ problem }),
      () => parseProblemBody({}),
    ];
    for (const parse of bad) {
      expect(parse).toThrow(BugsContractError);
    }
  });

  it('reads an opened report without an account, an image or a suggestion', () => {
    const report = parseOpenedReportBody({ report: { ...opened, account: null, imageId: null, suggestion: null, blocked: null, nickname: null } });
    expect(report).toMatchObject({ account: null, imageId: null, suggestion: null, blocked: null, nickname: null });
  });

  it('tells the refusals apart by status and text', () => {
    const errorOf = (fixture: { readonly status: number; readonly body: { readonly error: string } }) => new HttpError(fixture.status, fixture.body.error);
    expect(isBugRefusal(errorOf(forbidden), 'forbidden')).toBe(true);
    expect(isBugRefusal(errorOf(notFound), 'notFound')).toBe(true);
    expect(isBugRefusal(errorOf(invalidInput), 'invalidInput')).toBe(true);
    expect(isBugRefusal(errorOf(notFound), 'forbidden')).toBe(false);
    expect(bugWriteMessage(errorOf(notFound))).toBe(bugWriteMessages[0]);
    expect(bugWriteMessage(errorOf(forbidden))).toBe(bugWriteMessages[1]);
    expect(bugWriteMessage(errorOf(invalidInput))).toBe(bugWriteMessages[2]);
    expect(bugWriteMessage(new Error('network'))).toBe(bugWriteMessages[3]);
  });

  it('checks a problem’s fields by the contract’s limits', () => {
    expect(readProblemForm(formOf({ title: '  ' }), blankProblem).errors).toEqual({ title: 'Escreva o título do problema.' });
    const long = readProblemForm(
      formOf({
        title: 'a'.repeat(121),
        area: 'a'.repeat(61),
        rootCause: 'a'.repeat(2001),
        reach: 'a'.repeat(2001),
        pullRequests: 'a'.repeat(501),
        layer: 'cloud',
        status: 'done',
      }),
      blankProblem,
    );
    expect(Object.keys(long.errors)).toEqual(['title', 'area', 'rootCause', 'reach', 'pullRequests']);
    expect(long.fields).toMatchObject({ layer: 'front', status: 'new' });
    // A form without a field keeps the problem's own.
    expect(readProblemForm(formOf({ title: 'Outro' }), { ...blankProblem, area: 'Canais' }).fields.area).toBe('Canais');
  });

  it('words a report and a problem for the screens', () => {
    expect(kindLabel('confusing')).toBe('Fiquei confuso');
    expect(blockedLabel(true)).toBe('travou');
    expect(blockedLabel(false)).toBe('continuou');
    expect(blockedLabel(null)).toBeNull();
    expect(problemGroup('new')).toBe('open');
    expect(problemGroup('investigating')).toBe('open');
    expect(problemGroup('fixed')).toBe('fixed');
    expect(problemGroup('released')).toBe('fixed');
    expect(problemGroup('wont-fix')).toBe('wont-fix');
    expect(formatStepAt(0)).toBe('+0:00');
    expect(formatStepAt(367_100)).toBe('+6:07');
    expect(formatStepAt(3_725_000)).toBe('+1:02:05');
    const report = parseTriageList(reportsDefault.body).reports;
    expect(report.map(reportHeadline)).toEqual(['R-0042 · Algo quebrou · travou', 'R-0041 · Algo quebrou · travou']);
    expect(report.map(reportByline)).toEqual([`@daniel · ${listEntry?.page ?? ''}`, 'sem conta · /entrar']);
    const first = parseOpenedReportBody(reportDefault.body);
    expect(reportHeadline({ ...first, blocked: null })).toBe('R-0042 · Algo quebrou');
    expect(reportByline({ ...first, nickname: null })).toBe(`com conta · ${first.page}`);
    expect([similarLabel(1), similarLabel(6)]).toEqual(['1 relato parecido', '6 relatos parecidos']);
    expect([reportsLabel(1), reportsLabel(7)]).toEqual(['1 relato', '7 relatos']);
    expect([untriagedLabel(1), untriagedLabel(5)]).toEqual(['1 relato sem problema', '5 relatos sem problema']);
  });

  it('reads the area from the page, and keeps the address\u2019 other parameters', () => {
    expect(['/', '/diarios/x', '/d/abc', '/entrar?voltar=/', '/canais', '/qualquer'].map(areaOfPage)).toEqual(['Início', 'Diários', 'Diários', 'Entrar', 'Canais', 'Outras']);
    expect(withParams('?vista=ligados&area=Canais', { area: null, tipo: 'ideia' })).toBe('?vista=ligados&tipo=ideia');
    expect(withParams('?area=Canais', { area: null })).toBe('');
    expect([blockedSentence(true), blockedSentence(false), blockedSentence(null)]).toEqual(['não conseguiu continuar', 'conseguiu continuar', null]);
  });
});
