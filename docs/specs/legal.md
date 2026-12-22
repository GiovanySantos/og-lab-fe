# The privacy notice, the terms and their acceptance

LGPD plan, 2026-12-22 ([decisions.md](../decisions.md)). Contract: `contracts/profile/v1/`, reading 14.

## Pages

- **`/privacidade`** («Aviso de privacidade») and **`/termos`** («Termos de uso»): public, signed in or out, in the sign-in's frame made wide (`max-w-3xl`), scrolling inside the panel from `md`. Each shows its title, «Versão de DD/MM/AAAA», the text and links to the other text and to «Voltar ao OG Lab». The sign-in links both under its help text, and «Perfil» at the foot of the «Senha» tile («Aviso de privacidade», «Termos de uso»), so a signed-in member always finds them.
- The texts live in `src/features/legal/legalTexts.ts`. Their versions are dates, the same pair og-lab-be pins; changing a text means a new date in both repositories, and every member accepts again.
- The operator (controller, CNPJ or CPF, address, DPO and privacy e-mail) comes from `GET /app-config/legal`, served by the hosting Worker from its `LEGAL_*` variables ([infra.md](../infra.md)). Until it answers the page says «Carregando…»; an unset field, or an answer that cannot be read, reads «a informar».

## The acceptance

- Over every signed-in page, while `GET /profile/legal` answers `accepted: false`: the required dialog «Antes de continuar», before the nickname dialog of the first sign-in. No close button; Escape does nothing.
- It links both texts in a new tab, shows the health reminder and asks for two boxes, «Tenho 18 anos ou mais.» and «Li e aceito os Termos de uso e o Aviso de privacidade.». «Aceitar e continuar» checks the adult box first, then the other, before any request, and says which is missing. It sends `PUT /profile/legal` with the app's versions and `adult: true`.
- A 409 `legal.outdated.json` says «Os textos foram atualizados. Recarregue a página para ler a versão nova.»; other failures use the profile's general messages. «Sair» is the way out for whoever does not accept.
- It waits for the installation to name its operator: while `/app-config/legal` lacks the controller's name or the privacy e-mail, it does not show and the app works as before (owner, 2026-12-22).
- While the standing or the operator loads nothing shows; a standing or an operator that cannot be read leaves only the nickname dialog.

## Health

The app never asks about health and never validates or encourages any use. The reminder «O OG Lab é um espaço de troca entre adultos e não dá orientação de saúde. Evite escrever dados de saúde seus ou de outras pessoas.» is the same for everyone: in the acceptance and at the top of the diary form («Novo diário», «Configurações do diário»).
