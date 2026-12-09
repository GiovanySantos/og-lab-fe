# Início in mosaic (v1)

- Date: 2026-12-09. Status: specified, not built.
- Sources: the owner's decisions of 2026-12-09 ([decisions.md](../decisions.md)) and the final screens plan ([canvas](https://claude.ai/artifact/Cjp4NPHV7xp6LK3pbGQVyN), boards `V2Inicio`, `V2InicioAdmin`, `V2InicioVazio`, `V2InicioCarregando`, `V2InicioErro`, `V2InicioCelular`).
- Depends on: the profile's pronoun ([profile.md](profile.md)) and the diaries' pins ([diaries.md](diaries.md#pinning)). Look: the mosaic ([design-system.md](../design-system.md#mosaic)).

## Tiles

Four tiles in the mosaic grid, as on the canvas; on a phone they stack in this order.

1. **Greeting** (`#1F6B35`): «Seja bem-vinda, [primeiro nome]!», «bem-vindo» or «bem-vinde» by the profile's pronoun (`ela`, `ele`, `elu`), «bem-vinde» when none is chosen. Below it, one short line («Bom te ver de novo por aqui.»). The first name is the first word of the display name.
2. **Feeds fixados** (`#2F5D46`): the member's pinned feeds as pill links, each with its area («Diário ·»), its title and its owner or place. A **gold dot** (`#E6C36A`, 10 px) marks a feed with messages newer than the member's last visit to it, with the hidden text «, tem novidade» for screen readers. In v1 only diaries can be pinned; Discussões and Comunidade join the list when they exist.
3. **Mural de avisos** (`#16201A` with its border): the community notices, newest first, each with a title, a date and up to two lines of text. **Admins edit it** (`V2InicioAdmin`): add, edit and remove a notice from the tile itself. Members only read. This is where Discord's `avisos-e-anuncios` and the welcome and rules land.
4. **Diário fixado** (`#C9A24A`, the whole tile a link): one pinned diary, with its title, its `@apelido`, its strains and its last message. It is the pinned diary with the most recent message.

No tile repeats what the page already says: no section-title tiles, counters or tips ([design-system.md](../design-system.md#mosaic)).

## States

- **Empty** (`V2InicioVazio`): no pins and no notices. The greeting stays; the pins tile invites to «Ver diários» (link to the list); the notices tile reads «Nenhum aviso por enquanto.»; the pinned-diary tile is not shown, and the grid closes the gap.
- **Loading** (`V2InicioCarregando`): each tile keeps its size and shows a still placeholder (no shimmer under `prefers-reduced-motion`), and the greeting waits for the profile rather than guessing a pronoun.
- **Error** (`V2InicioErro`): a tile whose data failed shows the design system's error message with «Tentar de novo»; the others still render. Errors never move the grid.

## Pronoun at sign-up

Later, the invite's «definir senha» step also asks the pronoun (optional, same three choices), so the first Início already greets correctly. Until then a member sets it in the profile.

## Contract

The greeting reads `GET /profile` ([`contracts/profile/v1/`](../../contracts/profile/v1/README.md)); the pinned feeds and the pinned diary read `GET /diaries?scope=pinned` ([`contracts/diaries/v1/`](../../contracts/diaries/v1/README.md)), whose `hasNew` drives the gold dot. The notice board needs its own contract (`contracts/home/v1/`), written with the Início's implementation.

## Open questions

1. Who picks the single pinned diary when a member has several: this spec takes the one with the newest message; the owner may prefer a choice in the settings.
2. Whether notices expire or stay until an admin removes them (this spec: they stay).
