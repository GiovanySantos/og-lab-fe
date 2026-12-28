import { BrandMark } from '../../components/BrandMark';
import { PageTitle } from '../../components/PageTitle';
import { Panel } from '../../components/Panel';
import { TextLink } from '../../components/TextLink';
import type { LegalController } from '../../lib/legalConfig';
import { type LegalBlock, type LegalDocument, privacyNotice, termsOfUse } from './legalTexts';
import { privacyNoticePath, termsOfUsePath } from './legalPaths';
import { useLegalController } from './useLegalController';

/** Which text the page shows. */
export type LegalKind = 'privacy' | 'terms';

const documents: Readonly<Record<LegalKind, (controller: LegalController) => LegalDocument>> = {
  privacy: privacyNotice,
  terms: termsOfUse,
};

const unread: LegalController = { name: null, document: null, address: null, dpoName: null, privacyEmail: null };

function Block({ block }: { readonly block: LegalBlock }) {
  if (block.kind === 'paragraph') {
    return <p className="mt-3">{block.text}</p>;
  }
  return (
    <ul className="mt-3 flex list-disc flex-col gap-2 pl-6">
      {block.items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

/**
 * «Aviso de privacidade» (`/privacidade`) and «Termos de uso» (`/termos`): public pages, signed in
 * or out, with no top bar, in the login page's frame made wide for reading. The operator's
 * identity comes from the hosting Worker; until it answers the page says «Carregando…», and a
 * field it lacks reads «a informar». The page scrolls inside its panel from `md` (no page scroll).
 */
export function LegalDocumentPage({ kind }: { readonly kind: LegalKind }) {
  const controller = useLegalController();
  const document = documents[kind](controller.data ?? unread);
  const otherPath = kind === 'privacy' ? termsOfUsePath : privacyNoticePath;
  const otherLabel = kind === 'privacy' ? 'Termos de uso' : 'Aviso de privacidade';

  return (
    <main className="flex min-h-[calc(100dvh-var(--beta-h,0px))] justify-center px-4 py-10 md:h-[calc(100dvh-var(--beta-h,0px))] md:min-h-0 md:py-6 short:py-4">
      <title>{`${document.title} · OGLAB`}</title>
      <Panel className="w-full max-w-3xl md:max-h-full md:scroll-inside">
        <BrandMark />
        <PageTitle className="mt-4">{document.title}</PageTitle>
        <p className="mt-2 text-green-gray">Versão de {document.versionLabel}</p>
        {controller.isPending ? (
          <p role="status" className="mt-6 text-green-gray">
            Carregando…
          </p>
        ) : (
          <>
            <p className="mt-6">{document.intro}</p>
            {document.sections.map((section) => (
              <section key={section.heading} className="mt-8">
                <h2 className="text-xl font-semibold">{section.heading}</h2>
                {section.blocks.map((block) => (
                  <Block key={block.kind === 'paragraph' ? block.text : block.items.join('\n')} block={block} />
                ))}
              </section>
            ))}
          </>
        )}
        <nav aria-label="Documentos" className="mt-8 flex flex-wrap gap-x-6">
          <TextLink to={otherPath}>{otherLabel}</TextLink>
          <TextLink to="/">Voltar ao OG Lab</TextLink>
        </nav>
      </Panel>
    </main>
  );
}
