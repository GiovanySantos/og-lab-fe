# 2026-12-29: The Biblioteca opens to every member

Decided by: the owner (2026-12-29, «No próximo PR quero deixar a feature pronta pra 100% dos usuários, não tem por que fasear, vamos entregar tudo»), after the plan «Biblioteca de estudos» shipped its six phases. It replaces the closed area of `docs/decisions/2026-12-28-library-screens.md`.

- **The menu links «Biblioteca»** at `/biblioteca`, on the side menu and in the phone's «Mais», in production and beta alike: no phase, no flag. «Academia OG» is now the only area «Em breve».
- **og-lab-be opens the area** with a migration that seeds `biblioteca` `view` and `participate` for `novato` on `basic` (access v1, reading 3), as Diários, so every member reads, marks, keeps «Meu caderno» and reviews. Writing and sending texts stays with the function Professor (`create-content`), archiving with Moderador (`moderate`); an admin gives Professor in «Gestão» › «Pessoas».
- **An empty shelf** says «Nenhum texto na estante ainda.» until a Professor publishes the first text; then the text shows to every member its audience lets in.
