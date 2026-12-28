import { formatReportInstant } from '../reports/reportFormat';
import type { BugView } from '../gestaoPaths';
import { type TriagedReport, blockedLabel, kindLabel } from './bugsContract';

export { formatReportInstant as formatBugInstant };

/** A step's time after the first step kept: «+0:08», «+6:07», «+1:02:05». */
export function formatStepAt(at: number): string {
  const seconds = Math.floor(at / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = String(seconds % 60).padStart(2, '0');

  return hours > 0 ? `+${String(hours)}:${String(minutes).padStart(2, '0')}:${rest}` : `+${String(minutes)}:${rest}`;
}

/** «R-0042 · Algo quebrou · travou». */
export function reportHeadline(report: TriagedReport): string {
  const blocked = blockedLabel(report.blocked);
  return [report.reference, kindLabel(report.kind), ...(blocked === null ? [] : [blocked])].join(' · ');
}

/** «@daniel · /diarios/…» or «sem conta · /entrar». */
export function reportByline(report: TriagedReport): string {
  const who = report.nickname !== null ? `@${report.nickname}` : report.withAccount ? 'com conta' : 'sem conta';
  return `${who} · ${report.page}`;
}

/** «1 relato parecido», «6 relatos parecidos». */
export function similarLabel(count: number): string {
  return count === 1 ? '1 relato parecido' : `${String(count)} relatos parecidos`;
}

/** «1 relato», «7 relatos». */
export function reportsLabel(count: number): string {
  return count === 1 ? '1 relato' : `${String(count)} relatos`;
}

/** «1 relato sem problema», «5 relatos sem problema». */
export function untriagedLabel(count: number): string {
  return count === 1 ? '1 relato sem problema' : `${String(count)} relatos sem problema`;
}

/** «Bugs»' three views of the reports. */
export const viewLabels: Readonly<Record<BugView, string>> = { untriaged: 'Sem problema', linked: 'Ligados', dismissed: 'Descartados' };

/** The opened report's long words for `blocked`. */
export function blockedSentence(blocked: boolean | null): string | null {
  return blocked === null ? null : blocked ? 'não conseguiu continuar' : 'conseguiu continuar';
}

/** The app's areas, by the first segment of a page's path, for «Bugs»' area filter. */
const areaBySegment: Readonly<Record<string, string>> = {
  '': 'Início',
  diarios: 'Diários',
  d: 'Diários',
  discussoes: 'Discussões',
  comunidade: 'Comunidade',
  parceiros: 'Parceiros',
  canais: 'Canais',
  biblioteca: 'Biblioteca',
  academia: 'Academia',
  perfil: 'Perfil',
  gestao: 'Gestão',
  dados: 'Dados',
  entrar: 'Entrar',
  'esqueci-senha': 'Entrar',
  'definir-senha': 'Entrar',
  'trocar-senha': 'Entrar',
  termos: 'Textos legais',
  privacidade: 'Textos legais',
};

/** The area a report came from, read from its page: «/diarios/…» is «Diários»; anything else «Outras». */
export function areaOfPage(page: string): string {
  const segment = page.split(/[/?#]/)[1] ?? '';
  return areaBySegment[segment] ?? 'Outras';
}
