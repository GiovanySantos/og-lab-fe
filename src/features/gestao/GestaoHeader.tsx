import type { RefObject } from 'react';

import { PageHeader } from '../../components/PageHeader';
import { gestaoPaths } from './gestaoPaths';

interface GestaoHeaderProps {
  readonly title: string;
  readonly subtitle: string;
  /** The h1, for a screen that sends focus back to it, such as before a failed read is tried again. */
  readonly titleRef?: RefObject<HTMLHeadingElement | null> | undefined;
  /** For a screen whose path changes while it stays the same screen («Denúncias» from `md`). */
  readonly focusPath?: string | undefined;
}

/**
 * The header of «Gestão»'s full screens («Pessoas», «Denúncias»): «← Gestão» back to the panel,
 * then the h1 and the subtitle. The panel itself has no visible header.
 */
export function GestaoHeader({ title, subtitle, titleRef, focusPath }: GestaoHeaderProps) {
  return (
    <PageHeader
      title={title}
      subtitle={subtitle}
      back={{ to: gestaoPaths.home, label: 'Gestão' }}
      titleRef={titleRef}
      focusPath={focusPath}
    />
  );
}
