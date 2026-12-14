/**
 * Discussões (docs/specs/discussions.md, «Screens»): the topics' mosaic at `/discussoes`, a
 * forum's list at `/discussoes/:forum`, one topic of it at `/discussoes/:forum/:topic`, and a
 * discussion at `/discussoes/d/:id`. Forum ids are page slugs (`duvidas`, `breeders`), never `d`.
 */
export const discussoesPath = '/discussoes';

export function forumPath(forum: string): string {
  return `${discussoesPath}/${encodeURIComponent(forum)}`;
}

export function topicPath(forum: string, topic: string): string {
  return `${forumPath(forum)}/${encodeURIComponent(topic)}`;
}

export function discussionPath(id: string): string {
  return `${discussoesPath}/d/${encodeURIComponent(id)}`;
}
