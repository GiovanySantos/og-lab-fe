import { NavItemLink } from '../../components/NavItemLink';
import { PageHeader } from '../../components/PageHeader';
import { gestaoPaths } from './gestaoPaths';

interface GestaoHeaderProps {
  readonly title: string;
  readonly subtitle: string;
}

const sections = [
  { to: gestaoPaths.people, label: 'Pessoas' },
  { to: gestaoPaths.roles, label: 'Cargos' },
  { to: gestaoPaths.liveClasses, label: 'Acesso às aulas ao vivo' },
] as const;

/**
 * The header of every «Gestão» screen: its h1 and subtitle, then the area's own navigation,
 * whose current item carries `aria-current="page"`.
 */
export function GestaoHeader({ title, subtitle }: GestaoHeaderProps) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <nav aria-label="Gestão" className="mt-6">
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
