import type { RefObject } from 'react';

import { NavItemLink } from '../../components/NavItemLink';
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

const sections = [
  { to: gestaoPaths.people, label: 'Pessoas' },
  { to: gestaoPaths.roles, label: 'Cargos' },
  { to: gestaoPaths.liveClasses, label: 'Acesso às aulas ao vivo' },
  { to: gestaoPaths.reports, label: 'Denúncias' },
] as const;

/**
 * The header of every «Gestão» screen: its h1 and subtitle, then the area's own navigation,
 * whose current item carries `aria-current="page"`.
 */
export function GestaoHeader({ title, subtitle, titleRef, focusPath }: GestaoHeaderProps) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} titleRef={titleRef} focusPath={focusPath} />
      <nav aria-label="Gestão" className="mt-6 short:mt-3">
        <ul className="flex flex-wrap items-start gap-x-8 gap-y-2">
          {sections.map((section) => (
            <li key={section.to}>
              <NavItemLink to={section.to} label={section.label} />
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
