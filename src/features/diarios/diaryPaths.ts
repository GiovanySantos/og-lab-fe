/** Diários (docs/specs/diaries.md): the members' list; each diary at `/diarios/:id`. */
export const diariesPath = '/diarios';

/** A diary's page: the same screen as the list, with that diary open (decisions, 2026-12-11). */
export function diaryPath(id: string): string {
  return `${diariesPath}/${encodeURIComponent(id)}`;
}
