import { PageHeader } from '../components/PageHeader';
import { ShellContainer } from './shell/ShellContainer';

/**
 * Root error boundary of the router. It replaces the whole shell, which may be
 * what failed, and never reads the error: its text is for logs, not for people.
 */
export function RouteErrorPage() {
  return (
    <main id="conteudo" className="pb-16">
      <title>Algo deu errado · OGLAB</title>
      <ShellContainer>
        <div className="shell-inset">
          <PageHeader
            title="Algo deu errado"
            subtitle="Não foi possível mostrar esta página. Recarregue ou tente de novo mais tarde."
          />
          <p className="mt-8">
            {/* A full page load starts the app again from a clean state. */}
            <a
              href="/academia"
              className="rounded-sm font-semibold text-success-green underline underline-offset-4"
            >
              Ir para a Academia OG
            </a>
          </p>
        </div>
      </ShellContainer>
    </main>
  );
}
