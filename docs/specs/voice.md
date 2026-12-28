# Canais (voice, v1)

- Date: 2026-12-28. Status: contract written ([`contracts/voice/v1/`](../../contracts/voice/v1/README.md)), with its validator (`src/features/canais/api/voiceContract.ts`) and the MSW mocks (`src/mocks/voiceHandlers.ts`); the screens under `src/features/canais/` and the «Canais de voz» tile of «Dados» › «Saúde» (`contracts/data/v1/`, `voice.*.json`). og-lab-be serves `/voice` and the room. Decision: [2026-12-28-voice-channels.md](../decisions/2026-12-28-voice-channels.md).
- Sources: the canvas «Canais de voz e cotas na Saúde», approved by the owner on 2026-12-28 in its second version (everyone may speak, a large mute button), and the voice budget of the same day.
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

Each channel is a page `canais.<channel>` of the access catalogue. A channel without `view` is hidden.

## Screens

- **From `md`**, as Comunidade: the channels' tile (four columns, `deep-green`) and the room (eight, `dark`). `/canais` opens the first channel beside the list; each channel is `/canais/<channel>`.
- **The channels' tile**: «Canais», «Salas de voz ao vivo. Você entra mudo e liga o microfone quando quiser falar.», then each group under a small upper-case heading and its channels as cards: the name, «<n> de <capacidade> · <m> com microfone ligado» (or «Vazia»), «Cheia» when full and «Você está aqui» on the room the reader is in. The list refreshes every 15 seconds while visible.
- **The room before entering**: its name, «<n> de <capacidade>», its description, who is in it («Na sala · <n>», with the legend «falando agora», «microfone ligado», «mudo»), and at the bottom «Você entra mudo. Para falar, é só ligar o microfone.» with «Entrar na sala». A full room shows «Sala cheia», disabled, and «A sala está cheia. Assim que alguém sair, a vaga abre.». Without `participate`: «Sua conta pode ver esta sala, mas ainda não entrar nela.».
- **In the room**: everyone as an avatar with the nickname, a microphone seal (green on, red with a slash muted) and a green ring while speaking; the reader first among those speaking, or last. At the bottom, **the mute button**, large and in the state's colour: red «Você está mudo · Clique para falar», green «Microfone ligado · Clique para ficar mudo»; beside it «Ninguém ouve você enquanto estiver mudo.» or «Todos na sala ouvem você.» and «Atalho: a tecla M liga e desliga o microfone.»; then «Sair da sala». The M key works while focus is not in a text field.
- **Moderators**: «Você modera esta sala» by the name; a person's avatar opens «Deixar @apelido mudo» and «Tirar @apelido da sala», with «Quem fica mudo pode ligar o microfone de novo. Quem sai da sala pode voltar.».
- **Muted by a moderator**: the toast «Um moderador deixou você mudo. Para voltar a falar, ligue o microfone.». **Removed**: the room closes with «Um moderador tirou você da sala.».
- **Below `md`**: the list is a screen, the room another with «‹ Canais», the people five per row, the mute button the window's width and «Sair da sala» under it.
- **States**: loading, error with «Tentar novamente», no channel open to the reader («Nenhum canal aberto para a sua conta.»), a channel not found («Esse canal não está mais disponível.»), the microphone refused by the browser («O navegador não liberou o microfone. Libere nas configurações do site para falar.», the reader still hears), connecting («Conectando…»), reconnecting («Reconectando…», up to three tries), and the room opened in another tab («Você abriu esta sala em outra aba.»).

Leaving the page or the room closes the connection and the microphone.

## «Dados» › «Saúde»

A tile «Canais de voz», in the last row beside «Imagens», «Rotas» and «Plano gratuito hoje» taking three columns each: «Áudio do mês» with its bar and «<usado> de 1.000 GB grátis no mês», «Agora: <salas> salas, <pessoas> pessoas, <m> microfones ligados.» and «Previsão do mês: uns <n> GB, dentro da faixa grátis.» (or «… cerca de US$ <x> acima da faixa grátis.»). Gold from 80 % of the free tier or when the forecast passes it; past it, «Custo no mês: US$ <x> até agora; previsão de US$ <y>.».

## Limits

The tickets count against the community routes' per-account limits, with 10 tickets a minute of their own. Each room takes 50 people.

## Out of v1

Camera and shared screen, recording, text chat inside the room, push-to-talk, per-person volume, managing channels from the app, a waiting list for a full room, and notifications of who entered.
