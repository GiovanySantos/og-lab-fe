/**
 * «Sem acesso ao autenticador» (second factor v1, «Recovery»): the ways back, in order. There is
 * no recovery by e-mail and no recovery code, so the text says why.
 */
export function LostAccessHelp({ className = '' }: { readonly className?: string }) {
  return (
    <div className={className}>
      <p>
        Por segurança, o OG Lab não desliga a verificação por e-mail nem por mensagem. Quem tomasse o seu e-mail tomaria a sua
        conta também.
      </p>
      <ol className="mt-4 flex list-decimal flex-col gap-2 pl-5">
        <li>Se você cadastrou um aparelho reserva, use o código dele.</li>
        <li>
          Se não, peça a outro admin para remover a sua verificação em Gestão › Pessoas. Ele confirma que é você por um canal que
          vocês já usam.
        </li>
        <li>Se não houver outro admin, quem administra o projeto no Supabase remove pelo painel.</li>
      </ol>
      <p className="mt-4 text-green-gray">Depois de entrar, ative a verificação de novo com o aparelho novo.</p>
    </div>
  );
}
