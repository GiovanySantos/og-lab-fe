# Canais (voice, v1)

- Date: 2026-12-28. Status: contract written ([`contracts/voice/v1/`](../../contracts/voice/v1/README.md)), with its validator (`src/features/canais/api/voiceContract.ts`) and the MSW mocks (`src/mocks/voiceHandlers.ts`); the screens under `src/features/canais/` and the «Canais de voz» tile of «Dados» › «Saúde» (`contracts/data/v1/`, `voice.*.json`). og-lab-be serves `/voice` and the room. Decisions: [2026-12-28-voice-channels.md](../decisions/2026-12-28-voice-channels.md) and [2026-12-28-voice-channel-management.md](../decisions/2026-12-28-voice-channel-management.md).
- Sources: the canvas «Canais de voz e cotas na Saúde», approved by the owner on 2026-12-28 in its second version (everyone may speak, a large mute button) and in its third (moderators create and delete channels, the people at the centre of the room, who is in a room seen from outside), and the voice budget of the same day.
- Look: the mosaic ([design-system.md](../design-system.md#mosaic)), as Comunidade.

## What Canais is

The Discord server's voice channels: rooms where members talk live, with a limit of people each. The menu's «Canais» (the headset) opens it. Only voice: no camera, no shared screen and no recording in v1.

- **Everyone enters muted.** Anyone in the room turns the microphone on and off at will; there is no turn, queue or raised hand (the owner, 2026-12-28).
- To bound the cost, og-lab-be transmits at most 6 voices at once, those speaking now or most recently, without showing it (contract, readings chosen 4).
- The audio goes between the browser and Cloudflare Realtime SFU; og-lab-be never receives it and stores nothing about a room.

## Who may do what

| Action | What it opens | Seeded rule |
|---|---|---|
| `view` | the channel in the list, with who and how many are in it | `novato` on `basic` |
| `participate` | entering the room, speaking | `novato` on `basic` |
| `moderate` | «Deixar mudo» and «Tirar da sala» on anyone in the room | the Moderador function |
| `moderate` on `canais` | «Novo canal» and «Excluir canal» | the Moderador function |

Each channel is a page `canais.<channel>` of the access catalogue. A channel without `view` is hidden. A channel created in the app enters open to whoever sees «Canais»; closing it to someone is done in «Gestão» › «Acesso».

## Screens

- **From `md`**, as Comunidade: the channels' tile (four columns, `deep-green`) and the room (eight, `dark`). `/canais` opens the first channel beside the list; each channel is `/canais/<channel>`.
- **The channels' tile**: «Canais», «Salas de voz ao vivo. Você entra mudo e liga o microfone quando quiser falar.», then each group under a small upper-case heading and its channels as cards: the name, «<n> de <capacidade> · <m> com microfone ligado» (or «Vazia»), «Cheia» when full and «Você está aqui» on the room the reader is in. The list refreshes every 15 seconds while visible.
- **The room before entering**: its name, «<n> de <capacidade>», its description, who is in it («Na sala · <n>», with the legend «falando agora», «microfone ligado», «mudo», and the same cards as inside, refreshed every 5 seconds, or «Ninguém na sala agora.»), and at the bottom «Você entra mudo. Para falar, é só ligar o microfone.» with «Entrar na sala». A full room shows «Sala cheia», disabled, and «A sala está cheia. Assim que alguém sair, a vaga abre.». Without `participate`: «Sua conta pode ver esta sala, mas ainda não entrar nela.».
- **In the room**: everyone as a card at the centre of the panel, on both axes, as in Discord: the avatar with a microphone seal (green on, red with a slash muted) and the nickname; large cards up to 6 people, compact ones past that. While speaking, a whole green ring with a gap around the photo and a green border on the card. The reader first among those speaking, or last. At the bottom, **the mute button**, large and in the state's colour: red «Você está mudo · Clique para falar», green «Microfone ligado · Clique para ficar mudo»; beside it «Ninguém ouve você enquanto estiver mudo.» or «Todos na sala ouvem você.» and «Atalho: a tecla M liga e desliga o microfone.»; then «Sair da sala». The M key works while focus is not in a text field.
- **Moderators**: «Você modera esta sala» by the name; the «⋯» in the corner of a person's card opens «Deixar @apelido mudo» and «Tirar @apelido da sala», with «Quem fica mudo pode ligar o microfone de novo. Quem sai da sala pode voltar.».
- **Managing channels** (`moderate` on `canais`): «Novo canal» by the heading opens «Novo canal» with «Nome» (and «Endereço: /canais/<id>»), «Descrição (opcional)», «Grupo» (an existing group or «Novo grupo…», which asks «Nome do grupo novo») and «Limite de pessoas» (2 to 50, 50 by default), and «Criar canal»; the new channel opens with the toast «Canal <nome> criado.». Each card's «⋯» has «Excluir canal», which confirms «Excluir o canal «<nome>»?» and says it cannot be undone. Whoever is in that room leaves at once with «Um moderador excluiu o canal «<nome>», e você saiu da sala. Escolha outro canal na lista.».
- **Muted by a moderator**: the toast «Um moderador deixou você mudo. Para voltar a falar, ligue o microfone.». **Removed**: the room closes with «Um moderador tirou você da sala.».
- **Below `md`**: the list is a screen, the room another with «‹ Canais», the cards wrapping at the centre, the mute button the window's width and «Sair da sala» under it.
- **States**: loading, error with «Tentar novamente», no channel open to the reader («Nenhum canal aberto para a sua conta.»), a channel not found («Esse canal não está mais disponível.»), the microphone refused by the browser («O navegador não liberou o microfone. Libere nas configurações do site para falar.», the reader still hears), connecting («Conectando…»), reconnecting («Reconectando…», up to three tries), and the room opened in another tab («Você abriu esta sala em outra aba.»).

Leaving the page or the room closes the connection and the microphone.

## «Dados» › «Saúde»

A tile «Canais e aulas ao vivo» (named «Canais de voz» until 2026-12-31, when the Academia's live classes joined it on their own Realtime app: [2026-12-31-realtime-and-durable-objects-in-saude.md](../decisions/2026-12-31-realtime-and-durable-objects-in-saude.md)), in the last row beside «Imagens», «Rotas» and «Plano gratuito hoje» taking three columns each: «Faixa grátis do mês» with its bar and «<usado> de 1.000 GB grátis no mês, somando os dois», for «Canais» and the Academia together; then one line per app, «Canais» and «Academia», each «<usado> · previsão <n>», the Academia «ainda não configurada» while its app is not set up; «Agora nos Canais: <salas> salas, <pessoas> pessoas, <m> microfones ligados.» and «Previsão do mês: uns <n> GB, dentro da faixa grátis.» (or «… cerca de US$ <x> acima da faixa grátis.»), on the total. Gold from 80 % of the free tier or when the total's forecast passes it; past it, «Custo no mês: US$ <x> até agora; previsão de US$ <y>.».

## Limits

The tickets count against the community routes' per-account limits, with 10 tickets a minute of their own. Each room takes 50 people.

## Out of v1

Camera and shared screen, recording, text chat inside the room, push-to-talk, per-person volume, renaming or moving a channel from the app, a waiting list for a full room, and notifications of who entered.
