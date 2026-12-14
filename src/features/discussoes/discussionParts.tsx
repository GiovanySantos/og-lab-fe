import { Link } from 'react-router';

import { Chip, NewDot } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import type { Discussion } from './api/discussionsContract';
import { discussionMeta } from './discussionText';
import { discussionPath } from './discussoesPaths';

/**
 * A row of a discussions list, the whole row a link: the title with the dot of news and the marks
 * «Destaque», «Resolvida» and «Trancada», then the meta line.
 */
export function DiscussionRow({ discussion, replies = true }: { readonly discussion: Discussion; readonly replies?: boolean }) {
  return (
    <Link
      to={discussionPath(discussion.id)}
      className="flex min-h-16 flex-col justify-center gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-2.5 -outline-offset-2 hover:bg-plant-black/44"
    >
      <span className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 text-[0.9375rem] font-semibold wrap-break-word">{discussion.title}</span>
        {discussion.hasNew && <NewDot />}
        {discussion.featured && (
          <Chip size="sm" tone="gold">
            Destaque
          </Chip>
        )}
        {discussion.status === 'resolved' && (
          <Chip size="sm">
            <DiaryIcon name="check" size={14} />
            Resolvida
          </Chip>
        )}
        {discussion.locked && (
          <Chip size="sm">
            <DiaryIcon name="lock" size={14} />
            Trancada
          </Chip>
        )}
      </span>
      <span className="text-[0.8125rem] wrap-break-word text-off-white/80">{discussionMeta(discussion, { replies })}</span>
    </Link>
  );
}
