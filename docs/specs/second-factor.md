# Admins' second factor (v1)

- Date: 2026-12-23. Status: built in the app against the mocks (`src/features/secondFactor/`); og-lab-be implements `contracts/second-factor/v1/` in parallel.
- Sources: the owner's approval of the prototype and proposal («comece», 2026-12-23; [decisions/2026-12-23-admin-two-factor.md](../decisions/2026-12-23-admin-two-factor.md)) and the approved screens in the project's files (`mfa-admins/`).
- Contract: [`contracts/second-factor/v1/`](../../contracts/second-factor/v1/README.md).

Only accounts with the `admin` role see any of this. Members never send a second factor request.

## «Perfil»: the row and its dialog

- Inside the «Senha» tile, under the password form, a row «Verificação em duas etapas» with a badge «Ligada» or «Desligada», one sentence, and «Ativar» (no device) or «Gerenciar». The profile grid does not scroll on desktop, so the row lives in the «Senha» tile instead of a tile of its own; the dialog carries the rest.
- **Ativar** opens the registration at once: «Nome do aparelho» (prefilled «Celular»; 1 to 32 characters, no control character), «Continuar», then the steps: the authenticator apps, the QR code (`<img>` from the contract's SVG `data:` URL, alt «QR code para o app autenticador»), the key in groups of four with «A chave só aparece agora. Não mande para ninguém.», and the first code with «Ativar». On success the dialog closes and the row says «Pronto. A verificação em duas etapas está ligada.». The key and the QR code live only in the component's state.
- **Gerenciar** lists the devices with their dates. With one device: no «Remover», and an alert panel «Cadastre um aparelho reserva.»; with more: «Remover» on each, and the note that a code is asked and one device always stays. «Adicionar aparelho reserva» while there are fewer than 5 (prefilled «Aparelho reserva»).
- A session that has not confirmed a code yet (`code-required.json` on the registration) confirms one from an existing device first, then the registration goes on by itself. A removal answered `recent-code-required.json` asks for a code too, then runs again by itself.

## Sign-in: «Confirme que é você»

- After the password, an admin whose account has a device sees «Confirme que é você» on the sign-in panel (title «Confirme que é você · OGLAB»): «Código de 6 dígitos» (`inputmode="numeric"`, `autocomplete="one-time-code"`, spaces allowed, 6 digits checked before sending), the device to use when there is more than one, «Confirmar» («Confirmando…» while it runs), and «Perdi acesso aos meus aparelhos».
- `POST /session/second-factor` answers a session body and a new cookie, adopted like a sign-in; the access token stays in the session client's memory. A wrong code clears the field and focuses it with «Código incorreto ou vencido…».
- An admin with no device, a member, or a status that cannot be read goes on at once: the gates below ask again, and the API decides on every request.
- **Sem acesso ao autenticador**: why there is no recovery by e-mail, then the ways back in order (the backup device, another admin in «Gestão» › «Pessoas», the Supabase dashboard), «Voltar» and «Sair».

## The gate of «Gestão» and «Dados»

- Both areas read `GET /admin/second-factor` before anything else. A session that must confirm a code sees a dark tile «Confirme que é você» with the code (and the same «Perdi acesso…» help); an account with no device once the requirement started sees a gold tile «Ative a verificação em duas etapas» with «Ativar agora», which opens the registration in a dialog. Once the code is confirmed, every query reads again and the area opens.
- «Denúncias» (`/gestao/denuncias`) stays outside the gate, as the contract leaves it.
- The forced password change (`/trocar-senha`) and «Perfil»'s password change answer `code-required.json` for an admin with a device whose session has not confirmed a code: the app asks for the code (inline on `/trocar-senha`, in a dialog in «Perfil», with «Cancelar»), then sends the same password again.

## «Gestão» › «Pessoas»: removing another admin's verification

- The record of another account holding `admin` shows «Verificação em duas etapas»: «Ligada, com N aparelho(s).» and «Remover verificação», or «Desligada: nenhum aparelho cadastrado.». Never on the signed-in admin's own record (the server answers `self.json`), never on a member's.
- «Remover verificação» opens a danger confirmation, focus on «Cancelar»: «Remover a verificação de {nome}?», saying the person signs in with the password only until they turn it on again, to confirm the request through a channel they already use and never by e-mail alone, and that the removal is in the audit log. On success the record closes with «Verificação em duas etapas de {nome} removida.».

## Mocks

`?secondFactor=off|on|two|required|team` (README). The one good code is `123456`.
