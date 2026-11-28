import { PageTitle } from './PageTitle';

interface PageHeaderProps {
  readonly title: string;
  readonly subtitle: string;
}

export function PageHeader({ title, subtitle }: PageHeaderProps) {
  return (
    <div className="pt-8">
      {/* Back link slot: empty on the entrance, kept so titles never move between screens (§8). */}
      <div className="h-7" />
      <PageTitle className="mt-4">{title}</PageTitle>
      <p className="mt-2 text-lg text-green-gray">{subtitle}</p>
    </div>
  );
}
