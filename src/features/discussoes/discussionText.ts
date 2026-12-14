import { formatDiaryDay } from '../diarios/api/diaryDates';
import type { Discussion } from './api/discussionsContract';

/** «1 discussão», «41 discussões». */
export function discussionCount(count: number): string {
  return `${count.toLocaleString('pt-BR')} ${count === 1 ? 'discussão' : 'discussões'}`;
}

/** «sem resposta», «1 resposta», «7 respostas». */
export function replyCount(count: number): string {
  return count === 0 ? 'sem resposta' : `${count.toLocaleString('pt-BR')} ${count === 1 ? 'resposta' : 'respostas'}`;
}

/**
 * The line under a discussion's title: its topics, «@apelido», the replies when asked and the day
 * of the last activity, always dd/mm/aaaa as in Diários (owner, 2026-12-11).
 */
export function discussionMeta(discussion: Discussion, { replies }: { readonly replies: boolean }): string {
  return [
    ...(discussion.topics.length > 0 ? discussion.topics.map((topic) => topic.name) : [discussion.forum.name]),
    `@${discussion.author.nickname}`,
    ...(replies ? [replyCount(discussion.replyCount)] : []),
    formatDiaryDay(discussion.lastActivityAt),
  ].join(' · ');
}
