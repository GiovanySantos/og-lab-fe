# 2026-12-28: A Professor chooses who reads each text

Decided by: the owner (2026-12-28), answering «Quem pode ler?» with «quem cria o texto deve ter controle disso», a choice the approved canvas already shows; the project's coordinator confirmed it covers this change.

- **The contract.** Library v1 gains `GET /library/audiences` (reading 13), for whoever holds `create-content`: the levels and plans by rank and every role but the system ones by name, names only, never who holds a role. A Professor no longer needs access v1's admin-only catalogue to choose.
- **The screen.** «Quem pode ler», in «Escrever texto» and in «Dados do texto»: «Todos os membros que podem ver a Biblioteca» or «Só quem eu escolher», the latter from a minimum level and plan, by role, or both, as an access rule. Choosing nobody is refused before sending.
- **When the choices cannot load,** the field stays out of the form and the text keeps the rule it has, saying so.

This replaces the audience limitation of `docs/decisions/2026-12-28-library-screens.md`.
