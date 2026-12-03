# «Gestão» row actions: the `danger` look and one «Gerenciar» per person

- Date: 2026-12-01. Frontend branch `fe/gestao-actions` from `fe/auth-layer` b42ff29.
- Sources: the owner's taste card of 2026-12-01 (P1 and P2, both chosen against the recommendation); the [design system](../design-system.md) («Button», «Dialog, ConfirmDialog and FormDialog», «Gestão», «Forced colours»); the [decision log](../decisions.md) (2026-11-26, a state never rests on colour alone); the authentication layer spec («Screens»; removed after its batch closed, `git show 4ecd1a5:docs/specs/auth-layer.md`).
- No contract, route or backend change: only how the existing actions look and are reached.

## Decisions (owner, 2026-12-01)

- **P1, red on these actions.** The actions that end sessions or delete are red, at their entry point and on the confirm button of their dialog: «Desativar», «Redefinir senha» and a role's «Excluir». «Reativar», «Editar nome», «Editar cargos» and «Renomear» do not change.
- **P2, one «Gerenciar» button.** Each row of the people table has a single «Gerenciar» that gives access to that person's actions: «Editar nome», «Editar cargos», «Desativar» or «Reativar», «Redefinir senha». The admin's own row keeps today's behaviour: only «Editar nome» and «Editar cargos», with «Sua conta» in place of the others. «Cargos» keeps «Renomear» and «Excluir» on the row: P2 is for people only.

## Acceptance criteria

1. **A `danger` button variant in the kit.** `alert-red` outline and text on the `plant-black` fill. Hover, active and focus have their contrast measured and recorded in the design system (text at least 4.5:1, outline and focus ring at least 3:1). In forced colours the label stays the signal. `ConfirmDialog` takes a `tone` prop (`tone="danger"`) that draws its confirm button in `danger`; the «Desativar», «Redefinir senha» and «Excluir» dialogs use it. «Cancelar» keeps the initial focus.
2. **«Gerenciar».**
   - A WAI-ARIA APG menu button or disclosure, with no new dependency: built on the kit.
   - Its accessible name identifies the person, as today's row buttons do (the name and e-mail, the e-mail alone for an account without a name).
   - Keyboard: Enter, Space and ↓ open it; the arrows move between items when it is a menu; Escape closes it and returns focus to «Gerenciar».
   - When the dialog of an action closes (confirmed or cancelled), focus returns to the same row's «Gerenciar». This replaces today's focus on «Desativar»/«Reativar».
   - «Desativar» and «Redefinir senha» use the `danger` look among the items.
   - Targets at least 44 px; it works at 320 px; no motion beyond information, and reduced motion respected.
3. **«Cargos».** The row's «Excluir» uses `danger`, and so does the confirm button of `DeleteRoleDialog`.
4. **Design system.** `docs/design-system.md` documents the `danger` variant (when to use it, its contrast, forced colours) and the «Gerenciar» pattern. `docs/decisions.md` is not edited here.
5. **Tests.** `ConfirmDialog` with its tone; the people table and page (opening, moving, Escape, focus returning after a dialog, the own row); «Cargos» and `DeleteRoleDialog`.

## Design notes

- **Menu button.** «Gerenciar» follows the APG menu button pattern (`aria-haspopup="menu"`, `aria-expanded`, a `menu` of `menuitem`s): the items are commands on one person, one Tab stop per row replaces four, and the pattern's keyboard model is the one asked for. Tab leaves the menu and closes it; Home and End reach the first and last item.
- **In the flow, not floating.** The table's sideways scroll region (`DataTable`) would clip a floating menu, so the menu opens under «Gerenciar», inside the cell, and the row grows. The actions column keeps one width whether the menu is open or not, so the table never reflows on opening.
- **Focus.** Choosing an item sends focus to «Gerenciar» before the dialog opens, so the kit's `Dialog` returns focus there when it closes, after a temporary password too.
