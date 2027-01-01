import { PageHeader } from '../../components/PageHeader';
import { academiaPaths } from './academiaPaths';

/**
 * A screen of the Academia that another pull request builds (the course, the lesson, the live
 * room): routed now, so the entrance's links lead somewhere, and replaced by the real page.
 */
export function UnderConstructionPage({ title }: { readonly title: string }) {
  return (
    <>
      <title>{`${title} · OGLAB`}</title>
      <PageHeader
        title={title}
        subtitle="Esta tela da Academia OG está em construção."
        back={{ to: academiaPaths.home, label: 'Academia OG' }}
      />
    </>
  );
}
