import type { ReviewAnswer } from '../api/libraryContract';

/** The review's steps in days (reading 17). */
export const reviewSteps = [1, 3, 7, 14, 30] as const;

const stepAfter = (days: number): number => reviewSteps.find((step) => step > days) ?? 30;

/** The days each answer sets from a card at `current` days (reading 17). */
export function nextIntervals(current: number): Readonly<Record<ReviewAnswer, number>> {
  const hard = Math.max(3, current);
  return { forgot: 1, hard, easy: stepAfter(hard) };
}

/** Today's date, `YYYY-MM-DD`, in the community's time zone. */
export function todayInSaoPaulo(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

/** `date` plus `days`, both as `YYYY-MM-DD`. */
export function addDays(date: string, days: number): string {
  const moved = new Date(`${date}T12:00:00Z`);
  moved.setUTCDate(moved.getUTCDate() + days);
  return moved.toISOString().slice(0, 10);
}

/** The seven dates of the week of `date`, Monday first. */
export function weekOf(date: string): readonly string[] {
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const monday = addDays(date, -weekday);
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}
