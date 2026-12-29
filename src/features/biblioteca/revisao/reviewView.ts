import type { ReviewAnswer, ReviewDay } from '../api/libraryContract';
import { addDays } from './reviewSchedule';

/** The answers' names on the canvas «Revisão de hoje», approved on 2026-12-28. */
export const answerNames: Readonly<Record<ReviewAnswer, string>> = {
  forgot: 'Não lembrei',
  hard: 'Com esforço',
  easy: 'Lembrei fácil',
};

/** When a card comes back after an answer: «volta amanhã», «em 3 dias», «em 1 semana»… */
export function whenBack(days: number): string {
  if (days === 1) {
    return 'volta amanhã';
  }
  if (days % 7 === 0) {
    return days === 7 ? 'em 1 semana' : `em ${String(days / 7)} semanas`;
  }
  return days === 30 ? 'em 1 mês' : `em ${String(days)} dias`;
}

/** A passage split around the first whole-word place of its hidden word, or `null` when it has none. */
export function withGap(quote: string, hidden: string): { readonly before: string; readonly after: string } | null {
  const word = /[\p{L}\p{N}]/u;
  let from = 0;

  for (;;) {
    const at = quote.indexOf(hidden, from);
    if (at === -1) {
      return null;
    }
    const end = at + hidden.length;
    if (!word.test(quote.charAt(at - 1)) && !word.test(quote.charAt(end))) {
      return { before: quote.slice(0, at), after: quote.slice(end) };
    }
    from = at + 1;
  }
}

const weekdayLetters = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'] as const;
const weekdayNames = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'] as const;

/** The week's bars: each day's letter, its name and its cards, Monday first. */
export function weekBars(week: readonly ReviewDay[]): readonly { readonly letter: string; readonly name: string; readonly cards: number }[] {
  return week.map((day, index) => ({ letter: weekdayLetters[index] ?? '', name: weekdayNames[index] ?? '', cards: day.cards }));
}

/** An upcoming date's name: «Amanhã», or its weekday, «Sexta». */
export function upcomingName(date: string, today: string): string {
  if (date === addDays(today, 1)) {
    return 'Amanhã';
  }
  const weekday = (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
  const name = weekdayNames[weekday] ?? '';
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** «1 cartão», «8 cartões». */
export const cardsLabel = (count: number): string => (count === 1 ? '1 cartão' : `${String(count)} cartões`);
