# 2026-12-23: Admins confirm a code from an authenticator app (second factor)

Decided by: owner (approved the prototype and proposal of 2026-12-22, «comece», 2026-12-23: optional for a week, then required for «Gestão» and «Dados»; the code at every sign-in; recovery by a second device, another admin or the Supabase dashboard; no recovery codes and no recovery by e-mail), Tech Lead (the contract). Recorded in `contracts/second-factor/v1/`.

- **The contract comes first.** `contracts/second-factor/v1/` holds the routes, bodies and refusals: the admin's own devices under `/admin/second-factor`, the code at `POST /session/second-factor`, which answers a new session body and cookie, another admin's removal under `/admin/accounts/{id}/second-factor`, and the gate's two refusals, `code-required.json` and `enrollment-required.json`, on every route of «Gestão» and «Dados».
- **Supabase keeps the devices.** They are Supabase Auth's TOTP factors; neither the app nor og-lab-be stores a secret. The QR code reaches the app as an SVG `data:` URL, and the key and the `otpauth://` URI come with it for typing by hand.
- **When it becomes required** is kept per environment in og-lab-be's database: 7 days after its migration ran there. The owner can move it.
- **Password changes need the code** from an admin with a device, since Supabase refuses a new password from a session that has not confirmed one: `POST /session/password` and `POST /profile/password` answer `code-required.json` then.
- **No recovery codes and no recovery by e-mail.** The ways back are the second device, another admin's removal (audited), and the Supabase dashboard.
- The screens follow the prototype in the project's files (`mfa-admins/`), described in [specs/second-factor.md](../specs/second-factor.md):
  - **Perfil**: the row «Verificação em duas etapas» sits inside the «Senha» tile, with «Ativar» or «Gerenciar» opening one dialog for the devices, instead of the prototype's tile of its own, because the profile grid does not scroll on desktop and a fifth tile would not fit.
  - **The sign-in step** comes after the password only for an admin with a device; an admin with no device, or a status the app cannot read, goes on, and the gates ask again.
  - **The gate** stands in front of «Gestão» (panel and «Pessoas») and «Dados»; «Denúncias» stays outside, as the contract leaves it.
  - **Another admin's removal** lives in the person's record in «Pessoas», only for other accounts holding `admin`, never on one's own.
