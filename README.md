# og-lab-fe

Frontend da Academia OG, do OG Lab: React, TypeScript estrito, Vite, Tailwind CSS v4, TanStack Query e React Router. O app conversa só com o [og-lab-be](https://github.com/GiovanySantos/og-lab-be), na própria origem, e não guarda nenhum valor do Supabase. A sala da aula ao vivo, onde roda o SDK do Zoom, é um pacote à parte, em `room/`.

O og-lab-fe funciona junto com o backend, [og-lab-be](https://github.com/GiovanySantos/og-lab-be): o frontend serve as páginas e repassa ao backend as rotas da API (`/session`, `/admin`, `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry` e `/media`). Os dois repositórios são públicos. Para contribuir, veja o [CONTRIBUTING.md](CONTRIBUTING.md); para reportar uma vulnerabilidade, o [SECURITY.md](SECURITY.md).

> **O que está publicado.** Em https://oglab.app.br (produção, do `main`) e https://beta.oglab.app.br (beta, da `dev`) o app tem login (`/entrar`), a troca de senha obrigatória (`/trocar-senha`), «Sair» e a «Gestão» para administradores. A página inicial (`/`) é o Início em mosaico: a saudação pelo pronome («Seja bem-vinda, Ana!») com o botão das regras da comunidade, o mural de avisos e os cards «Feeds fixados» e «Diário fixado», ainda vazios; o avatar no canto superior direito abre o Perfil (`/perfil`), e quem ainda não tem @apelido precisa escolher um antes de usar o app. No menu, todas as áreas levam às suas páginas: «Início», «Academia OG», «Discussões», «Diários», «Comunidade», «Parceiros», «Canais» e «Biblioteca»; «Feeds fixados» mostra as discussões e as abas da Comunidade fixadas. A Comunidade (`/comunidade`) tem doze abas fixas em três grupos, cada uma um feed contínuo com fotos. Em Parceiros (`/parceiros`), quem tem um espaço ou pode criar um vê «Meu espaço» e «Criar meu espaço» acima do mosaico, e quem modera vê «Moderação». A Academia OG (`/academia`) tem a entrada com os cursos gravados à esquerda e as aulas ao vivo à direita, a página do curso, a aula, a sala ao vivo e a «Gestão › Academia» para administradores (docs/decisions/2027-01-01-publish-academy.md). O `npm run dev` e o `npm run dev:be` voltaram a subir o MSW. Veja [docs/decisions.md](docs/decisions.md) (2026-12-08).

## O que roda onde

| Peça | Endereço | Como sobe |
|---|---|---|
| og-lab-be | `http://127.0.0.1:3000` | No og-lab-be, pelo README dele |
| Supabase local | `http://127.0.0.1:54321`, usado só pelo og-lab-be | No og-lab-be, com Docker |
| App (este repositório) | `http://127.0.0.1:5173` | `npm run dev` ou `npm run dev:be` |
| Sala da aula ao vivo (`room/`) | `http://127.0.0.1:5174` | `npm --prefix room run dev` |

Abra sempre `http://127.0.0.1:5173`, nunca `http://localhost:5173`: a sala e o og-lab-be confiam só nessa origem exata. Os dois servidores do Vite usam `strictPort`: se a porta estiver ocupada, eles param em vez de mudar de porta.

## Pré-requisitos

- **Node.js 24**, a partir da 24.15.0. O `.nvmrc` pede a 24: com o nvm, rode `nvm install` e `nvm use` na raiz. O app também aceita o Node 22 a partir da 22.22.2 (o `engines` do `package.json` é `^22.22.2 || >=24.15.0`), mas o og-lab-be pede o Node 24, então use o 24 nos dois.
- **npm**, o que vem com o Node.
- **Git.**
- **Docker**, só para o Supabase local, que o og-lab-be sobe. O modo simulado (`npm run dev`) não precisa de Docker nem do backend.
- **No Windows:** use o WSL 2 com uma distribuição Linux (por exemplo, Ubuntu) e rode tudo dentro dele. Clone os repositórios no sistema de arquivos do Linux (por exemplo, `~/projetos/og-lab-fe`), não em `/mnt/c/…`: ali o Vite fica lento e não percebe quando um arquivo muda. O navegador pode ser o do Windows; veja [Problemas comuns](#problemas-comuns).

## Instalação

```sh
git clone https://github.com/GiovanySantos/og-lab-fe.git
cd og-lab-fe
npm ci
npm --prefix room ci
```

A sala tem as próprias dependências, e o SDK do Zoom fica só nela. No fim, o `npm --prefix room ci` mostra um aviso do SDK do Zoom: é só um aviso.

## Variáveis de ambiente

Para rodar na sua máquina, **não crie nenhum arquivo `.env`**. Com as variáveis vazias, o app abre a sala em `http://127.0.0.1:5174`, e a sala aceita o app em `http://127.0.0.1:5173`.

Cada pacote tem um único nome público, de propósito sem segredo nenhum:

| Pacote | Variável | Modelo | O que faz |
|---|---|---|---|
| App | `VITE_LIVE_ROOM_ORIGIN` | `.env.example` | A origem da sala que o app abre num frame. Vazia, o servidor de desenvolvimento e os testes usam `http://127.0.0.1:5174` |
| Sala | `VITE_APP_ORIGIN` | `room/.env.example` | A origem do app, a única de que a sala aceita mensagens. Vazia, o servidor de desenvolvimento e os testes usam `http://127.0.0.1:5173` |

Os guards (`config/publicEnv.ts` no app e `room/config/roomEnv.ts` na sala) derrubam o build, o servidor de desenvolvimento e os testes quando:

- aparece qualquer outro nome `VITE_`, num arquivo `.env*` ou no ambiente do processo. Isso inclui as antigas `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` e o nome do outro pacote. Se você tem um `.env.development.local` antigo com as duas do Supabase, apague-o;
- o valor não é exatamente uma origem: tem caminho, barra no fim, query, hash ou credenciais;
- no servidor de desenvolvimento, no `vite preview` e nos testes, o host não é `127.0.0.1` nem `[::1]` (`localhost` não serve);
- num build, o valor não é `https` num host fora da própria máquina, como `https://sala.exemplo`.

A chave do site do Turnstile (o captcha de «Esqueci minha senha») não é uma variável `VITE_` nem fica no repositório: o Worker do app a entrega em tempo de execução, da variável `TURNSTILE_SITE_KEY` do Worker de cada ambiente no painel do Cloudflare (a mesma chave nos dois) (veja [Deploy](#deploy)). Em `npm run dev`, `npm run dev:be` e nos testes, o MSW responde com as chaves de teste documentadas pelo Cloudflare.

Valor vazio conta como ausente: um build sem ele passa, mas a página da aula ao vivo não consegue abrir a sala. Nenhuma mensagem mostra o valor. O build do app também falha quando um arquivo que ele escreve em `dist/` contém `sb_secret_`, `sb_publishable_` ou um texto com cara de JWT: nenhuma chave do Supabase vai para um cliente.

Onde pôr um valor de produção: só no passo de build do pacote dele ou num `.env.production.local` desse pacote (o `.gitignore` ignora todo `.env.*`, menos o `.env.example`). Nunca o exporte para o job inteiro, porque o guard de um pacote recusa o nome do outro. O Vite lê `.env` e `.env.local` em todos os modos (testes, desenvolvimento, build e preview), e o `npm run preview` lê também o `.env.production.local`, com as regras de desenvolvimento. Por isso um valor `https` num desses arquivos derruba os testes ou o preview, e um valor em `127.0.0.1` no `.env` ou no `.env.local` derruba o build.

## Primeira execução, na ordem

### 1. O og-lab-be primeiro

Suba o backend pelo README do [og-lab-be](https://github.com/GiovanySantos/og-lab-be), que ensina tudo do lado dele; este README não repete os comandos de lá. Siga, na ordem, as seções «1. Pré-requisitos», «2. Instalar», «3. Banco local (Supabase)», «4. Variáveis de ambiente» e «5. Build e start». A seção «8. Com o frontend» junta os dois. Use a branch do og-lab-be que traz a camada de autenticação (`feat/auth-layer`, enquanto ela não entrar na `main`): o app precisa das rotas `/session`, `/admin` e `/academy` dela, e das rotas `/profile` e `/home` para o Início e o Perfil.

Do lado do app, só duas coisas importam, e o README do og-lab-be já as configura assim:

- o backend escuta em `127.0.0.1:3000`, para onde o proxy do Vite manda as rotas dele;
- o `APP_ORIGIN` do backend é exatamente `http://127.0.0.1:5173`, com `NODE_ENV=development` (seção «4. Variáveis de ambiente» de lá). Com outro valor, o backend recusa o login e toda escrita, e a tela de login mostra «Não foi possível entrar agora. Tente de novo em instantes.».

### 2. O app contra o backend

```sh
npm run dev:be
```

Abra `http://127.0.0.1:5173`. Toda página, menos `/entrar`, exige sessão; depois de entrar, `/` abre o Início.

O modo `be` do Vite (lido só em `src/main.tsx`) deixa as rotas do backend para o og-lab-be. O proxy do servidor de desenvolvimento manda `/session`, `/admin`, `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry` e `/media` para `http://127.0.0.1:3000`, por uma só chave, `^/(session|admin|academy|profile|home|diaries|discussions|community|partners|access|telemetry|media)(/|\?|$)`, então `/gestao`, `/parceiros` e `/sessions` ficam com o app. Ele mantém o `Origin` do navegador e não acrescenta cabeçalho `X-Forwarded-*`. O MSW continua servindo só os cursos, que o og-lab-be ainda não tem: antes, pergunta ao backend se o token pode ler a academia (`GET /academy/live-classes`) e recusa se não puder. Nesse modo, o MSW não registra nada no console.

A sessão: o refresh token fica só no cookie httpOnly do og-lab-be, e o access token só na memória do app. Um recarregamento restaura a sessão por `POST /session/refresh` enquanto aparece «Verificando acesso…». Com «Manter conectado» marcado, a sessão dura até 7 dias; sem marcar, até fechar o navegador.

### 3. A sala da aula ao vivo (opcional)

Num segundo terminal:

```sh
npm --prefix room run dev
```

Veja [Aula ao vivo e Zoom](#aula-ao-vivo-e-zoom) para o que dá para testar sem e com o Zoom.

### 4. Primeiro acesso

- **A conta de teste do seed:** `default@example.com`, com a senha `123@Mudar` (seção «3.3 Usuário de teste do seed» do README do og-lab-be). Ela só existe no Supabase local, criada pelo seed do og-lab-be: a senha é pública e só vale na sua máquina. É uma conta de aluno, que vê a Academia OG e as aulas ao vivo abertas.
- **Virar admin para abrir a Gestão (`/gestao`):** rode o roteiro `supabase/scripts/grant-first-admin.sql` do og-lab-be como a seção «6. Primeiro admin para a Gestão» do README de lá ensina, com o e-mail de uma conta ativa do Supabase local. Se você já tinha entrado com essa conta, saia («Sair») e entre de novo. O roteiro arma a troca obrigatória de senha, então o primeiro acesso leva a `/trocar-senha`, onde você cria uma senha de pelo menos 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial; a senha antiga deixa de valer (na `default@example.com`, a `123@Mudar`). Daí em diante, «Gestão» aparece no menu lateral, e por ela você cria as outras contas: cada pessoa recebe um convite por e-mail e cria a própria senha.

## Modo simulado (sem backend)

```sh
npm run dev
```

Abra `http://127.0.0.1:5173`. O [MSW](https://mswjs.io) serve todos os contratos: `contracts/session/v1/` (com um pote de cookies guardado no mock, nunca em `document.cookie`), `contracts/admin/v1/`, `contracts/academy/v1/`, o join de `contracts/live/v1/`, `contracts/profile/v1/`, `contracts/media/v1/` (envio e leitura de imagens: uma imagem enviada responde os próprios bytes, e as fotos das mensagens das fixtures respondem desenhos de uma planta, em retrato ou paisagem; `GET /media/uploads`, que diz se os envios estão pausados; e o espaço de imagens da «Gestão», `GET` e `PUT /admin/media/space`, só admins), `contracts/home/v1/`, `contracts/data/v1/` («Dados», em `/dados`, só admins), `contracts/telemetry/v1/` (os erros do navegador que o app relata) e `contracts/diaries/v1/`: Diários em `/diarios` (com fotos nas mensagens: o mock aceita no `POST` de uma mensagem o `imageId` de uma imagem que ele mesmo entregou com `use=message`, uma vez só, e responde `image-unusable.json` a qualquer outro), os diários públicos em `/public/diaries` (sem entrar, sem menu e sem nenhum link para fora da lista e dos diários) e as denúncias em `/gestao/denuncias` (só admins). Nas Discussões (`contracts/discussions/v1/`, em `/discussoes`) as respostas e a mensagem de abertura de «Nova discussão» também levam uma foto, com as mesmas regras do `imageId`; a discussão «Folhas amarelando na 3ª semana de flora» tem fotos na abertura e numa resposta. Na Comunidade (`contracts/community/v1/`, em `/comunidade`) as mensagens também levam uma foto, com as mesmas regras do `imageId`; a aba «Encontros e eventos» tem duas fotos, uma com legenda e outra sozinha.

As contas fictícias:

- qualquer e-mail e senha entram como Ana Souza, aluna;
- `bruno.lima@example.com` entra como Bruno Lima, admin no primeiro acesso: vai para `/trocar-senha` e depois para a página inicial, com a «Gestão» no menu lateral;
- `carla.mendes@example.com` e `daniel.rocha@example.com` estão inativas e recebem o erro de login.

Os mocks guardam o estado na memória da página, então um recarregamento recomeça o cenário. Nenhum e-mail sai de verdade: o convite de «Nova pessoa» e os links de recuperação de «Redefinir senha» e de «Esqueci minha senha» ficam na caixa de correio simulada (`src/mocks/mockMailbox.ts`), cada um com o link `/definir-senha?token_hash=…&type=invite|recovery` que o e-mail traria. O console do navegador mostra esse link a cada «envio»: abra-o na mesma aba (um recarregamento zera os mocks) para ver «Definir senha». «Esqueci minha senha» fica em `/esqueci-senha`, pelo link da página de login, com o widget do Cloudflare Turnstile carregado de `https://challenges.cloudflare.com` com uma chave de teste: é o único script de terceiros do app, só nessa página (docs/decisions.md, 2026-12-09). Sem rede até o Cloudflare, a página avisa que a verificação não carregou. O MSW registra no console do navegador as requisições que simula, inclusive o login e a troca de senha, então a senha digitada aparece ali.

Cada rota lê um cenário do endereço quando o app abre; depois do redirecionamento para `/entrar`, o parâmetro `voltar` o mantém. Por exemplo, `http://127.0.0.1:5173/gestao?admin=error`. Os cenários da academia e da aula ao vivo (`courses`, `liveClasses`, `tracks`, `live`, `learning`, `teaching`, `teachingUpload`, `academyAdmin`, `liveJoin`, `meeting`) continuam nos mocks, mas só servem quando a Academia OG voltar às rotas:

| Parâmetro | Valores | O que faz |
|---|---|---|
| `courses`, `liveClasses` | `default`, `empty`, `error` | As seções da academia |
| `tracks` | `default`, `empty`, `error` | O lado gravado da entrada da Academia (`GET /academy/tracks`) |
| `live` | `now`, `next`, `empty`, `error` | O lado ao vivo da entrada: sala aberta agora (1a), só a próxima marcada (1b), nada marcado (1c) (`GET /academy/live`, com «Lembrar» e «Me avise da próxima») |
| `learning` | `default`, `error` | As telas de curso (`/academia/cursos/:id`) e de aula (`/academia/aulas/:id`) dos cursos gravados (`contracts/academy/v1/`). `default`: os cursos `course.default.json` (módulos em ordem, com o Módulo 3 fechado) e `course.free.json` (aulas em qualquer ordem) e as aulas deles, a 3.3 da fixture e as outras montadas a partir do curso. Assistir a 90% de uma aula ou «Concluir» responde `progress.completed.json` (+2 XP), e a última aula do curso `progress.course-completed.json` (+17 XP); o mock não guarda o progresso nem serve vídeo, então o player mostra «Não foi possível carregar o vídeo». `error`: tudo responde 503 |
| `teaching`, `teachingUpload` | `default`, `first-time`, `paused`, `forbidden`, `error`; `ready`, `invalid` | «Enviar aula» (`/academia/enviar`, `contracts/academy/v1/`): a página do Mestre (`first-time`, sem pedidos e com o termo; `paused`, espaço cheio; `forbidden`, conta que não é Mestre) e a resposta ao fim do envio (`invalid`, o vídeo recusado na conferência) |
| `academyAdmin` | `default`, `empty`, `error` | A «Gestão › Academia» (`/admin/academy`): pedidos de vídeo, trilhas e cursos, em memória; `empty` começa sem trilha, curso nem pedido |
| `login` | `default`, `invalid-credentials`, `invalid-input`, `rate-limited`, `forbidden`, `unavailable` | A resposta do login |
| `recovery` | `default`, `captcha-failed`, `invalid-input`, `rate-limited`, `forbidden`, `unavailable` | A resposta a «Esqueci minha senha» (`POST /session/password-recovery`). `default` responde 202 sempre e só «envia» o e-mail a uma conta ativa; `captcha-failed` responde como o og-lab-be quando o Turnstile recusa o token |
| `legal` | `unset`, `example` | Quem opera a instalação, que `GET /app-config/legal` entrega (também em `npm run dev:be`): `unset`, nada definido, as páginas `/privacidade` e `/termos` mostram «a informar» e a janela de aceite não aparece; `example`, dados fictícios para ver as páginas preenchidas |
| `captcha` | `pass`, `block`, `interactive`, `missing` | A chave do site do Turnstile que `GET /app-config/captcha` entrega (também em `npm run dev:be`): as chaves de teste do Cloudflare que sempre passam, sempre bloqueiam ou sempre pedem interação, ou `missing`, o 503 de um ambiente sem chave. Com `dev:be`, o og-lab-be precisa da chave secreta de teste correspondente |
| `beta` | `on`, `off` | Se o beta fechado está ligado, como `GET /app-config/beta` responde (também em `npm run dev:be`): `on` mostra a faixa «Beta fechado» e a aba «Relatar problema»; `off` esconde as duas, como `CLOSED_BETA=off` no Worker |
| `betaReports` | `default`, `down` | Os relatos do beta (`contracts/beta/v1/`). `default`: cada relato recebe uma referência, a partir de `R-0042`. `down`: responde 503, então o relato fica guardado no aparelho e a aba mostra quantos aguardam envio |
| `betaTriage` | `default`, `empty`, `error`, `forbidden` | A aba «Bugs» da Gestão (`contracts/beta/v1/`, «Triage»). `default`: R-0042 e R-0041 sem problema, R-0039 ligado a P-07 e R-0040 descartado. `empty`: nenhum relato nem problema. `error`: responde 503. `forbidden`: responde 403 |
| `emailLink` | `default`, `invalid`, `rate-limited`, `forbidden`, `unavailable` | A resposta ao link do e-mail (`POST /session/email-link`). `default` confere o token que o mock emitiu: vale uma vez e só para o tipo dele |
| `session` | `default`, `expired`, `remember`, `must-change`, `admin`, `restore-failed` | `default`: sem cookie, então a página de login. `admin`: o cookie lembrado do Bruno, admin, já com a senha própria, então a abertura cai direto no app como admin (Início com «Novo aviso», «Editar regras» e a «Gestão»). `expired`: todo refresh e toda chamada à API respondem 401, então a primeira chamada depois de entrar encerra a sessão. `remember`: o cookie lembrado da Ana está lá, então a abertura (e «Tentar novamente») restaura a sessão dela. `must-change`: o cookie do Bruno, com a troca de senha pendente. `restore-failed`: um cookie cujo refresh responde 503, então «Não foi possível verificar seu acesso agora.» aparece até um login substituí-lo |
| `admin` | `default`, `error`, `forbidden`, `superadmin` | As rotas da equipe: `error` responde 503 em tudo, `forbidden` responde 403, `superadmin` faz do Bruno o superadmin, com a Eduarda Rocha como outra admin, para ver «Apagar conta» e as ações sobre admins em «Pessoa» |
| `data` | `default`, `busy`, `empty`, `error`, `forbidden`, `rate-limited` | As rotas de «Dados» (`contracts/data/v1/`, `/dados/saude` e `/dados/insights` com `session=admin`). `default`: as fixtures, com o ambiente e o período pedidos. `busy`: um dia inteiro de tráfego inventado, para ver os gráficos da «Saúde». `empty`: nada no período, a jornada dos «Insights» oculta (menos de 5 contas novas), a Academia ainda sem app do Realtime em «Canais e aulas ao vivo», «Academia» da «Saúde» e «Uso da Academia» da «Gestão › Academia» sem nenhuma pessoa-hora, sem medição e sem vídeo guardado (300 MB do beta livres), uma aula só, com menos de 5 pessoas na câmera e na tela e um professor sem @apelido, em «Academia ao vivo» dos «Insights», e nenhum curso, aula, trilha ou professor em «Academia gravada». O relato de erros do navegador (`POST /telemetry/client-errors`) sempre responde 204. `error`, `forbidden` e `rate-limited`: toda rota responde 503, 403 ou 429 |
| `secondFactor` | `off`, `on`, `two`, `required`, `team` | A verificação em duas etapas dos admins (`contracts/second-factor/v1/`, com `session=admin` ou entrando como o Bruno). `off`: ninguém tem aparelho e a exigência começa daqui a uma semana. `on`: o Bruno tem «Celular», então o login, a «Gestão» e os «Dados» pedem o código. `two`: também «Tablet reserva». `required`: ninguém tem aparelho e a exigência já começou, então a «Gestão» e os «Dados» pedem a ativação. `team`: como `two`, e a Ana também é admin, com «Celular», para ver «Remover verificação» em «Pessoas». O único código certo é `123456` |
| `profile` | `default`, `new`, `unnamed`, `terms`, `error` | O perfil (`contracts/profile/v1/`). `default`: a Ana é `@aninha` («ela») e o Bruno `@bruno` («ele»). `new`: ninguém tem @apelido nem pronome, então a janela obrigatória do @apelido aparece no primeiro acesso. `unnamed`: como `new`, e ninguém tem nome (`displayName: ""`), então a janela pede também o «Nome». `terms`: como `default`, mas ninguém aceitou os Termos de uso e o Aviso de privacidade, então, com `legal=example`, a janela «Antes de continuar» aparece em toda página logada até o aceite; nos outros cenários eles já estão aceitos. `error`: tudo responde 503. Na troca de senha do Perfil, a senha atual `senhaerrada` responde «Senha atual incorreta.»; qualquer outra vale. Os apelidos `bruno`, `admin…`, `suporte…`, `oglab…` e os de cargo respondem «Esse @apelido já está em uso.» |
| `media` | `open`, `warning`, `paused` | O espaço de imagens (`contracts/media/v1/`, leitura 8), no card «Imagens e vídeos» da «Gestão» (com `session=admin`) na «Foto» do Perfil e no «Anexar foto» dos Diários, das Discussões, da Comunidade e das salas dos criadores de conteúdo. `open` (o padrão): 2,4 GB de 9 GB, envios liberados. `warning`: 7,5 GB, perto do limite. `paused`: 8,2 GB, acima de 90 %, então todo envio de imagem responde 507 a «Foto» mostra «Envio de fotos pausado.» e os Diários, as Discussões, a Comunidade e as salas dos criadores mostram «Envio de fotos pausado enquanto a equipe revisa o espaço.» acima da caixa de texto. Em «Revisar», um teto que ainda deixa os envios pausados sem marcar «Manter novos envios pausados» responde 422; qualquer outro vale e muda o estado |
| `notices` | `default`, `empty`, `error` | O mural de avisos (`contracts/home/v1/`). `default`: os quatro avisos da fixture, publicados nas últimas 24 horas (o mais antigo some em cerca de 2 horas com a página aberta). `empty`: mural vazio. `error`: 503 |
| `rules` | `accepted`, `pending`, `none`, `error` | As regras da comunidade. `accepted` (o padrão): a versão 2 da fixture, já aceita por todos. `pending`: a mesma versão, ainda não aceita, então o botão mostra o alerta. `none`: nenhuma versão publicada, então o botão aparece sem alerta e o diálogo diz «As regras ainda não foram publicadas.» (admins também veem «Escrever regras»). `error`: 503 |
| `diaries` | `default`, `empty`, `many`, `error` | A lista de Diários (`contracts/diaries/v1/`). `default`: os dois diários da fixture e mais quatro, de outras pessoas e da Ana, com o da Ana fixado e o do Cobalo com novidade. `empty`: nenhum diário. `many`: 46 diários, para ver a lista carregar a página seguinte ao rolar. `error`: 503 em todas as rotas de Diários |
| `messages` | `default`, `empty`, `many`, `error` | O feed de cada diário. `default`: as mensagens da fixture e algumas a mais, em dias diferentes. `empty`: nenhum diário tem mensagens. `many`: 75 mensagens de sete pessoas em «Northern Lights no armário», para ver as mais antigas carregarem ao rolar para cima e a cor de cada autor. `error`: 503 no feed |
| `pinned` | `default`, `none` | O diário fixado (também o card «Diário fixado» do Início): `default`, a Ana fixou «Northern Lights no armário»; `none`, ninguém fixou nada |
| `public` | `default`, `empty`, `many`, `not-found`, `rate-limited`, `error` | Os diários públicos (`/public/diaries`). `default`: os diários públicos do cenário `diaries`, com as mensagens deles. `empty`: nenhum. `many`: mais 45, para ver a lista carregar a página seguinte ao rolar. `not-found`: a lista como em `default`, e todo diário responde que não existe. `rate-limited`: tudo responde 429 (limite por IP). `error`: tudo responde 503. Um diário só para membros ou inexistente sempre aparece como «Diário não encontrado.» |
| `reports` | `default`, `empty`, `error` | As denúncias da «Gestão» (`/gestao/denuncias`, com `session=admin`). `default`: as mensagens denunciadas dos diários, das discussões, das salas e da Comunidade (a do `@stoned` em «Boteco»), uma delas do Bruno, admin, que não pode ser suspenso, e o parceiro Tabacaria Ponto, com duas denúncias (os parceiros seguem o cenário `partners`). `empty`: nenhuma. `error`: 503 na lista |
| `diaryWrites` | `default`, `stale`, `forbidden`, `rate-limited`, `error` | As escritas de Diários. `stale`: salvar as configurações responde que o diário mudou em outra aba. `forbidden`, `rate-limited` e `error`: toda escrita (criar, salvar, fixar, enviar, editar, apagar, denunciar) responde 403, 429 ou 503 |
| `discussions` | `default`, `empty`, `error` | As Discussões (`contracts/discussions/v1/`), em `/discussoes`, com o link «Discussões» no menu, e as discussões fixadas em «Feeds fixados», no Início. `default`: as discussões da fixture em «Dúvidas», mais duas em cada tema e três no fórum dos breeders, que a Ana (`aluno`) não vê e o Bruno (admin) vê; a Ana fixou «Folhas amarelando na 3ª semana de flora». `empty`: nenhuma discussão. `error`: 503 em todas as rotas |
| `discussionWrites` | `default`, `stale`, `forbidden`, `rate-limited`, `error` | As escritas de Discussões. `stale`: salvar o título ou a moderação responde que a discussão mudou em outra aba. `forbidden`, `rate-limited` e `error`: toda escrita responde 403, 429 ou 503 |
| `community` | `default`, `quiet`, `empty`, `error` | A Comunidade (`contracts/community/v1/`), em `/comunidade`, com o link «Comunidade» no menu, e as abas fixadas em «Feeds fixados», no Início. `default`: as doze abas da fixture, com o feed da fixture em «Encontros e eventos» (duas fotos e uma mensagem removida pela moderação), uma mensagem em «Apresente-se» e em «Mural de recados» (removida) e duas em «Boteco», uma delas a denunciada de `@stoned`; a Ana fixou «Boteco». `quiet`: as doze abas, nenhuma com mensagem. `empty`: nenhuma aba aberta para quem lê. `error`: 503 em todas as rotas. O Bruno (admin) vê «Remover com motivo» em cada mensagem |
| `communityWrites` | `default`, `forbidden`, `rate-limited`, `error` | As escritas da Comunidade (enviar, editar, apagar, fixar, marcar como lida, denunciar, remover): `forbidden`, `rate-limited` e `error` respondem 403, 429 ou 503 |
| `partners` | `default`, `owner`, `empty`, `error` | Os Parceiros (`contracts/partners/v1/`). As telas de membro (`/parceiros`, uma seção, a busca, os cupons e a página de um parceiro), «Meu espaço» e a «Moderação», com o link «Parceiros» no menu, e as salas dos criadores (`contracts/creator-rooms/v1/`). `default`: os parceiros da fixture nas três seções, mais alguns para completar cada lista, quatro espaços aguardando revisão e o «Vidro Fino» pausado; a sala do «@canal.do.cultivo» tem as quatro mensagens da fixture, a última com uma foto e uma delas denunciada (na sala também dá para mandar foto, com as mesmas regras do `imageId` dos Diários), e a da «Laura Verde» uma; a Ana (`aluno`) vê as três seções e não tem espaço, e o Bruno (admin) modera. `owner`: como `default`, e a Ana tem a função «Parceiro OG Lab» e é dona do «Growbox Sul», com uma alteração aguardando revisão. `empty`: nenhum espaço e nenhuma mensagem. `error`: 503 em todas as rotas |
| `partnerWrites` | `default`, `stale`, `forbidden`, `rate-limited`, `error` | As escritas de Parceiros e das salas. `stale`: salvar, enviar para revisão, decidir ou pausar responde que o espaço mudou em outra aba. `forbidden`, `rate-limited` e `error`: toda escrita responde 403, 429 ou 503 |
| `voice` | `default`, `empty`, `full`, `error` | Os Canais de voz (`contracts/voice/v1/`), em `/canais`, com o link «Canais» no menu. `default`: os canais da fixture nos seus grupos; ao entrar, uma sala simulada lista as pessoas da fixture e você por último, liga e desliga o microfone e obedece à moderação, sem áudio de verdade (não há SFU no navegador local); quem modera (como `?session=admin`) cria e exclui canais, e quem está fora da sala vê quem está nela. `empty`: nenhum canal aberto para quem lê. `full`: todas as salas cheias. `error`: 503 em todas as rotas |
| `academyLive` | `default`, `now`, `empty`, `error` | As aulas ao vivo da Academia fora da sala (`contracts/academy-live/v1/`): a agenda da «Gestão › Academia», o «Agendar aula ao vivo» com a prévia do mês, cancelar, liberar e o limite do mês. `default`: as aulas de `manage.default.json` (janeiro de 2027: uma encerrada, duas por vir e uma esperando liberação); `now`: a primeira por vir com a sala aberta agora; `empty`: nenhuma aula; `error`: 503 em todas essas rotas. O resumo da entrada, «Lembrar» e «Me avise da próxima» são do cenário `live`. Liberar e mudar o limite pedem superadmin (`?admin=superadmin`) |
| `liveRoom` | `default`, `closed`, `paused`, `full`, `error` | A sala de uma aula ao vivo da Academia (`contracts/academy-live/v1/`), em `/academia/ao-vivo/lc-3f9a1c2b7d4e` (qualquer id `lc-` com 12 hexadecimais). `default`: o ingresso sai e uma sala simulada recebe você com as pessoas da fixture, liga e desliga microfone, câmera e tela, levanta e baixa a mão e obedece à moderação, sem áudio nem vídeo de verdade (não há SFU no navegador local); quem modera (como `?session=admin`) desliga, baixa a mão, tira da sala e encerra a aula. `closed`, `paused`, `full`: os 409 de sala fechada, horas do mês esgotadas e sala cheia. `error`: 503 |
| `library` | `default`, `empty`, `error` | A Biblioteca (`contracts/library/v1/`), em `/biblioteca`, aberta a todos os membros desde 2026-12-29 e no menu. `default`: os três textos da fixture na estante, com capítulos; quem é admin (como `?session=admin`) lê tudo, escreve os próprios textos numa página só (digitando, colando do Word ou do Google Docs, ou abrindo um PDF, EPUB, DOCX, TXT ou Markdown lido no próprio navegador; um PDF diagramado ou escaneado entra como imagem de cada página, com o texto guardado para a busca e o áudio), marca trechos, anota e fixa tópicos (a primeira leitura de «Solo vivo na prática» já traz as marcações da fixture), busca no texto, vê «Meu caderno», baixa o caderno em Markdown ou PDF, revisa os cartões do dia em «Revisão de hoje» (duas marcações da fixture já escondem uma palavra) e ouve o capítulo com a voz do aparelho; em «Aa» › «Leitura», lê rolando ou em «Páginas» (duas lado a lado a partir de 1024 px, viradas com ← →, pelas setas dos lados, nas bordas ou deslizando no celular), e quem não tem acesso vê a estante vazia. `empty`: nenhum texto. `error`: 503 em todas as rotas |
| `access` | `default`, `error`, `forbidden` | As rotas de acesso (`contracts/access/v1/`): `error` responde 503 em tudo, `forbidden` responde 403 nas rotas `/admin/access`. Diários e Parceiros as usam: em Diários, «Novo diário» aparece quando `GET /access/me` permite `create-space` (no padrão, os Diários ficam abertos a `novato` no plano `basic`: ver, participar e criar diário; moderar, só admins). As abas da Comunidade seguem as regras que a migration dela semeia: ver e escrever para `novato` no `basic`, remover com motivo para a função Moderador; cada aba é uma página `comunidade.<aba>` do catálogo, então uma regra ou exceção nela fecha ou abre só aquela aba |
| `liveJoin` | `default`, `forbidden`, `not-found`, `not-live`, `rate-limited`, `unavailable` | A resposta a «Entrar na aula» na página de uma aula ao vivo, uma por fixture de `contracts/live/v1/`, com os cabeçalhos |
| `meeting` | `default`, `waiting`, `load-fail`, `join-fail`, `expired`, `closed` | Troca a sala por uma simulação que roda esse cenário depois do join, para ver os estados da página sem a sala e sem o Zoom |

Os builds de produção não levam os mocks.

## Aula ao vivo e Zoom

> A aula ao vivo pelo Zoom abaixo é a versão antiga e sai quando as salas próprias da Academia a substituírem de vez.

A página de uma aula ao vivo (`/academia/aula-ao-vivo/<id>`, por «Ver aula ao vivo» ou «Ver detalhes» num cartão) abre o Zoom num frame quando a pessoa clica em «Entrar na aula». O código do Zoom roda só na sala, servida na própria origem (`http://127.0.0.1:5174`), que aceita mensagens só de `http://127.0.0.1:5173`.

**As variáveis do Zoom são opcionais para rodar o resto.** Elas ficam só no `.env` do og-lab-be (seção «4. Variáveis de ambiente» do README de lá), nunca no app nem na sala. Login, academia e Gestão funcionam sem elas. Sem elas, a sala não entra na aula:

- com `npm run dev:be`, o join responde 503, e a página mostra «Não foi possível entrar na aula agora. Tente de novo em instantes.»;
- com `npm run dev`, o join simulado entrega à sala uma assinatura fictícia, que o Zoom recusa: «A sala da aula recusou a entrada. Tente de novo.»;
- sem o servidor da sala, «Entrar na aula» termina depois de 15 s em «Não foi possível abrir a sala da aula neste navegador.»;
- para ver os estados da página sem sala, acrescente `meeting=` ao endereço (tabela acima).

Uma entrada de verdade precisa do og-lab-be com as variáveis do Zoom, de uma aula no catálogo do og-lab-be ligada a uma reunião de teste da conta Zoom da OGLAB e de uma conta com nome (na Gestão, «Editar nome»). Numa base nova, a lista de aulas ao vivo vem vazia: ainda não há tela para cadastrar aulas, e a seção «8. Com o frontend» do README do og-lab-be mostra como gravar uma aula de teste. O roteiro está na [spec da aula ao vivo](docs/specs/live-class-zoom.md), critério 19.

As duas origens de desenvolvimento diferem só pela porta, então são um mesmo site para o navegador: o armazenamento fica separado, mas os cookies são compartilhados. O cookie da sessão continua só com o app, porque `Path=/session` e `HttpOnly` impedem a sala de lê-lo ou recebê-lo. O isolamento de produção vem das premissas de hospedagem da spec, não desta configuração.

Só para o teste do navegador da spec, `ROOM_CSP_EVAL=wasm npm --prefix room run dev` serve a sala com `'wasm-unsafe-eval'` no lugar de `'unsafe-eval'` na CSP, para ver se o Zoom roda sem `eval`. Não muda mais nada e nunca chega a um build. Nunca ponha um nome `VITE_` no ambiente de um comando assim: os dois guards leem o ambiente do processo.

## Preview do build

`npm run preview` serve o `dist/` em `http://127.0.0.1:5173`, com `strictPort`, na mesma origem do servidor de desenvolvimento: pare o `npm run dev` antes. O Vite roda o preview como `serve` no modo `production`, então:

- ele manda a CSP versionada do app (`config/securityHeaders.ts`: tudo de `'self'`, imagens também de `data:`, frames só da sala, nada pode emoldurar o app, sem `'unsafe-inline'`, `'unsafe-eval'` nem curinga), mais `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` e `Referrer-Policy: no-referrer`. O servidor de desenvolvimento manda só o `frame-src` e o `frame-ancestors` da CSP, porque o React Refresh precisa de um script inline ali. A hospedagem copia esses valores depois;
- ele herda o proxy do servidor de desenvolvimento, então as rotas da API chegam ao og-lab-be na porta 3000. O build não tem mocks;
- o guard aplica as regras de desenvolvimento: um `VITE_LIVE_ROOM_ORIGIN` precisa estar em `127.0.0.1` ou `[::1]`, senão o preview não sobe.

**A sala não abre no preview.** O build só aceita uma origem `https` fora da máquina, e o preview só aceita uma em `127.0.0.1`; o único valor que os dois aceitam é o vazio, e aí o app buildado fica sem a origem da sala. O preview serve para conferir a CSP no console; para a aula ao vivo, use os servidores de desenvolvimento. O defeito está anotado como follow-up na [spec da aula ao vivo](docs/specs/live-class-zoom.md). `npm --prefix room run preview` serve o build da sala (`room/dist/`) em `http://127.0.0.1:5174`, com a CSP da sala sem o socket do servidor de desenvolvimento.

## Testes e checagens

```sh
npm run check
```

O `check` roda, em ordem: o lint do app, a checagem de tipos, os testes com cobertura (Vitest), o build (`dist/`), a instalação da sala (`npm --prefix room ci --ignore-scripts`; o postinstall do SDK só imprime um aviso), o lint, os tipos, os testes com cobertura e o build da sala (`room/dist/`) e, no fim, o `test:dist`. Ele precisa de rede para instalar as dependências da sala.

O CI roda em todo pull request, inclusive os de forks, e em todo push na `dev` e no `main`, com o Node do `.nvmrc`, só com permissão de leitura, sem nenhum segredo e sem scripts de instalação:

| Workflow | Job | O que verifica |
|---|---|---|
| `ci.yml` | Lint | O ESLint do app e o da sala |
| `ci.yml` | Typecheck | O TypeScript do app e o da sala |
| `ci.yml` | Tests and coverage (app) | `npm run test:coverage`: falha abaixo dos pisos de cobertura do `vite.config.ts` (95% de linhas, comandos e funções, 90% de ramos, sem mocks e helpers de teste) |
| `ci.yml` | Tests and coverage (room) | O mesmo na sala, com os pisos do `room/vite.config.ts` (98% de linhas e comandos, 97% de funções, 92% de ramos) |
| `ci.yml` | Build and dist audit | Os dois builds e o `test:dist` |
| `ci.yml` | Dependency audit | `npm audit --audit-level=high` nos lockfiles do app, da sala e do `deploy/` |
| `ci.yml` | Dependency review | Só em pull request: recusa uma dependência nova com alerta moderado ou pior |
| `ci.yml` | CI passed | Passa só se todos os outros passaram (ou foram pulados): é o check obrigatório no ruleset da `dev` |
| `codeql.yml` | CodeQL | Análise estática de segurança do TypeScript e dos workflows, também toda semana |
| `deploy-main.yml` | Deploy main | Disparado à mão, a partir da `dev`: leva o `main` até o último commit da `dev`, se ele passou no CI (veja [Fluxo de branches](#fluxo-de-branches)) |
| `deploy-cloudflare.yml` | Deploy to beta / production | Num push na `dev` ou no `main`, espera o «CI passed» do commit (se um push mais novo cancelou o CI dele, termina verde sem publicar e deixa o deploy para o commit novo), faz o build sem nenhum segredo e publica: a `dev` no beta, o `main` na produção (veja [Deploy](#deploy)) |

Juntos, os jobs do `ci.yml` cobrem tudo o que o `check` roda. As actions são fixadas por hash, e o Dependabot (`.github/dependabot.yml`) propõe toda semana as atualizações delas e dos pacotes do app e da sala, só de versões com pelo menos 7 dias de publicadas. O SDK do Zoom fica fora: ele é atualizado de propósito, depois de testado numa reunião de verdade.

Antes de rodar o `check`, pare o servidor da sala, porque o `npm ci` apaga e recria o `room/node_modules`, e o preview do app, porque o build recria o `dist/`.

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento em `http://127.0.0.1:5173`, com todos os contratos simulados |
| `npm run dev:be` | O mesmo servidor contra o og-lab-be em `127.0.0.1:3000`, só os cursos simulados |
| `npm --prefix room run dev` | O servidor de desenvolvimento da sala em `http://127.0.0.1:5174` (depois do `npm --prefix room ci`) |
| `npm run build` | Checagem de tipos, build de produção em `dist/` e o script do Worker em `dist-worker/` (`npm run build:worker`) |
| `npm run build:worker` | Só o script do Worker de hospedagem (`worker/index.ts`) em `dist-worker/index.js` |
| `npm run build:room` | Checagem de tipos e build de produção da sala em `room/dist/`, com a própria varredura de segredos |
| `npm run preview` | Serve o build de `dist/` em `http://127.0.0.1:5173` (veja [Preview do build](#preview-do-build)) |
| `npm --prefix room run preview` | Serve o build da sala de `room/dist/` em `http://127.0.0.1:5174` |
| `npm run typecheck` | Checagem de tipos do TypeScript |
| `npm run lint` | ESLint sem nenhum aviso permitido; a sala tem o dela (`npm --prefix room run lint`) |
| `npm test` | Vitest, uma vez |
| `npm run test:watch` | Vitest em modo watch |
| `npm run test:coverage` | Vitest uma vez, com cobertura; falha abaixo dos pisos. A sala tem o dela (`npm --prefix room run test:coverage`) |
| `npm run test:dist` | A auditoria estática de `dist/` e `room/dist/`: nenhum script ou estilo inline, atributo de evento ou URL `javascript:` no HTML, todo script e folha de estilo da mesma origem, nenhuma fonte `data:`, nenhum `eval(` ou `new Function(` no app, nenhuma chave do Supabase ou texto com cara de JWT, nenhum código da área de membros nos chunks dos diários públicos, e o `dist/_headers` com a CSP, o `X-Robots-Tag`, o HSTS, o `no-store` de `/definir-senha` e a CSP de `/esqueci-senha`. Rode depois dos dois builds |
| `npm run test:layout` | A checagem de layout num navegador de verdade, sem dependência nova: sobe o servidor de desenvolvimento com os mocks na porta 5199, abre o Chrome instalado (ou o de `CHROME_PATH`) e passa por todas as telas e cenários em larguras de 320 a 1920 px, na fonte padrão e na OpenDyslexic. Falha se a página rolar a partir de 768 px, se alguma tela rolar para o lado ou se um card do Perfil mudar de tamanho ao salvar ou mostrar erro. Ainda fora do `check` e do CI |
| `npm run check` | Tudo acima, na ordem descrita |

## Fluxo de branches

```
feature/*  ──PR──▶  dev  ──job «Deploy main»──▶  main
```

O passo a passo completo, que também orienta quem desenvolve com IA, está em [docs/workflow.md](docs/workflow.md); o [AGENTS.md](AGENTS.md) é o ponto de entrada que os agentes de IA leem primeiro.

- **Toda mudança entra pela `dev`, por pull request**, com o check «CI passed» verde, merge por squash e uma aprovação. Giovany e Otavio podem mergear sem a aprovação, mas nunca sem o PR nem sem o CI. O Dependabot também abre os PRs dele contra a `dev`.
- **Nenhum PR e nenhum commit vai direto para o `main`.** O único caminho é o job «Deploy main»: em **Actions › Deploy main › Run workflow**, escolha a branch `dev` e rode. Só quem tem permissão de escrita no repositório consegue rodá-lo. Ele confere se o último commit da `dev` passou no CI e avança o `main` até ele (fast-forward), então o `main` é sempre uma cópia da `dev`.
- O job empurra com uma deploy key, a única que o ruleset do `main` deixa passar. A chave privada é o segredo `MAIN_DEPLOY_KEY` do environment `main`, que só roda a partir da `dev`.

## Deploy

O app é publicado no Cloudflare (Workers static assets, com um script pequeno que encaminha as rotas do og-lab-be), em dois ambientes:

| Ambiente | Endereço | Branch |
|---|---|---|
| Produção | https://oglab.app.br | `main` |
| Beta | https://beta.oglab.app.br | `dev` |

- Todo merge na `dev` publica o beta, e o job «Deploy main» publica a produção, sempre depois de o CI passar no push (`.github/workflows/deploy-cloudflare.yml`). O build roda sem nenhum segredo; só o job de deploy, que não roda código do app, recebe o token do Cloudflare.
- O build escreve o `dist/_headers`, com a CSP, o `X-Robots-Tag` e o HSTS (com `includeSubDomains`, sem `preload`), o `no-store` de `/definir-senha` e `/definir-senha/*` e a CSP própria de `/esqueci-senha`, que libera só o Turnstile, a partir do `config/securityHeaders.ts`; o `test:dist` falha sem ele.
- **Proxy da API:** o Worker roda o script `worker/index.ts` só em `/session`, `/admin`, `/academy`, `/profile`, `/home`, `/diaries`, `/discussions`, `/community`, `/partners`, `/access`, `/telemetry`, `/media`, `/assets/*`, `/app-config/captcha` e `/app-config/legal` (`assets.run_worker_first`); os arquivos da raiz e a navegação do app nunca o chamam. Em `/assets/*`, um arquivo que não existe responde 404 sem cache, em vez do `index.html` guardado por um ano; em `/app-config/captcha`, ele entrega a chave do site do Turnstile do ambiente; em `/app-config/legal`, quem opera a instalação, das variáveis `LEGAL_*`. Ele repassa a requisição como veio (método, caminho, query, corpo, `Origin`, cookies e `Set-Cookie`) ao Worker `oglab-api` do og-lab-be, pelo service binding `API`, troca qualquer `x-env-id` do navegador pelo do ambiente (variável `ENV_ID`: `prod` ou `beta`), põe o `CF-Connecting-IP` no `X-Forwarded-For` e acrescenta os mesmos cabeçalhos de segurança e de robôs. Na API pública de diários (`/diaries/public` e abaixo), ele tira `Cookie` e `Authorization` antes de repassar e, na resposta, tira todo `Set-Cookie` e todo cabeçalho `Access-Control-*` e põe sempre `Cache-Control: no-store`. Sem o binding, responde 502 sem detalhe.
- **O deploy exige que o Worker `oglab-api` exista na conta do Cloudflare.** Um Worker com service binding para um serviço inexistente não publica: o primeiro deploy do og-lab-be vem antes.
- **Turnstile:** um widget só, em modo gerenciado, serve os dois hosts. A chave do site fica na variável `TURNSTILE_SITE_KEY` dos Workers `oglab-app-prod` e `oglab-app-beta`, definida fora do repositório (o `keep_vars` do `wrangler.jsonc` a mantém a cada deploy); a chave secreta vai só para o og-lab-be. Veja [docs/infra.md](docs/infra.md#turnstile-the-captcha-of-esqueci-minha-senha).
- O wrangler fica fora da instalação do app, em `deploy/` (`npm ci --prefix deploy --ignore-scripts`), com versão exata.
- A arquitetura, os workflows, a segurança do deploy e os nomes dos segredos e variáveis estão em [docs/infra.md](docs/infra.md).

## Instalar como aplicativo

O app é um PWA: no celular ele vai para a tela inicial e abre em tela cheia, sem a barra do navegador, com o ícone do OGLAB. Não passa pelas lojas e não precisa de nada além do site (`public/manifest.webmanifest` e os ícones de `public/icons/`).

- **Android (Chrome):** abra https://oglab.app.br, toque no menu ⋮ e em **Instalar app** (ou **Adicionar à tela inicial**).
- **iPhone (Safari):** abra https://oglab.app.br, toque em **Compartilhar** e em **Adicionar à Tela de Início**. No iPhone, o app instalado guarda a sessão separada do Safari, então é preciso entrar de novo uma vez.
- **Computador (Chrome ou Edge):** o ícone de instalar aparece na barra de endereço.

No celular, o app também oferece a instalação: um cartão «Instale o OGLAB no celular» no Início (com «Agora não», que o esconde naquele aparelho) e o item «Instalar o app» no «Mais». No Android, «Instalar» abre a janela de instalação do Chrome; no iPhone, mostra os passos acima. Nada disso aparece no computador nem no app já instalado ([docs/decisions/2026-12-30-install-button.md](docs/decisions/2026-12-30-install-button.md)).

O app instalado é o mesmo site: cada deploy já chega nele, e ele precisa de internet, pois não guarda nada para uso offline. A decisão está em [docs/decisions/2026-12-29-installable-app.md](docs/decisions/2026-12-29-installable-app.md).

## Problemas comuns

- **No WSL, o navegador do Windows não abre uma porta.** O Windows alcança as portas que o Vite abre em `127.0.0.1` dentro do WSL, então abra `http://127.0.0.1:5173` (e a sala, `http://127.0.0.1:5174`) no navegador do Windows. Já as portas que o Docker publica em `0.0.0.0`, como a `54321` do Supabase, não chegam ao Windows, e você não precisa delas: o navegador só fala com a 5173 e a 5174, o proxy do Vite fala com o og-lab-be na 3000, e o og-lab-be fala com o Supabase, tudo dentro do WSL. Para olhar o Supabase, use o terminal do WSL. Se a 5173 responde dentro do WSL (`curl -I http://127.0.0.1:5173`) mas não no Windows, o repasse de portas do WSL parou: rode `wsl --shutdown` no PowerShell, abra o WSL de novo e suba os servidores outra vez (ou reinicie o computador).
- **«Port 5173 is already in use».** Outro servidor (um `npm run dev`, um `npm run dev:be` ou um `npm run preview`) já está na porta. Pare-o; não mude a porta, porque a sala e o `APP_ORIGIN` do og-lab-be confiam nela.
- **«Public environment check failed».** Um nome `VITE_` que não é permitido, ou um valor fora das regras, num arquivo `.env*` ou no ambiente. A mensagem diz o nome, nunca o valor. Veja [Variáveis de ambiente](#variáveis-de-ambiente).
- **«Não foi possível entrar agora.» no `dev:be`.** O og-lab-be não está na porta 3000, o Supabase local está parado ou o `APP_ORIGIN` do backend não é exatamente `http://127.0.0.1:5173`. Outra causa comum: o og-lab-be subiu com `npm start`, que não lê o `.env`, e por isso as rotas de sessão e da Gestão respondem 503. Suba-o com `npm run start:local` ou `npm run watch` (seções «5. Build e start» e «9. Problemas comuns» do README de lá). Confira também se você abriu o app em `127.0.0.1`, não em `localhost`.
- **«Muitas tentativas de entrar.»** O og-lab-be limita as tentativas de login por endereço e por e-mail. Os limites ficam na memória do processo: espere alguns minutos ou reinicie o backend.
- **«Não foi possível verificar seu acesso agora.»** Ao recarregar a página, o backend não respondeu. Suba o og-lab-be e clique em «Tentar novamente».

## Dependências

- O `typescript` fica preso a versões de correção (`~6.0.3`): versões menores do TypeScript podem mudar a checagem de tipos, e o `typescript-eslint` 8.74 só suporta o TypeScript abaixo da 6.1 (`>=4.8.4 <6.1.0`). Atualize os dois juntos quando o `typescript-eslint` aceitar um TypeScript mais novo.
- Os projetos TypeScript do app checam também as declarações das bibliotecas (`skipLibCheck: false`), desde que o `@supabase/auth-js`, cujas declarações conflitavam com a biblioteca DOM do TypeScript 6, saiu com a camada de autenticação.
- O `unpdf` declara o tipo do `@napi-rs/canvas`, que só usa em servidores; o app nunca o carrega, e o `src/vendor.d.ts` declara esse módulo vazio para a checagem das declarações passar sem instalá-lo.
- O `room/tsconfig.app.json` usa `skipLibCheck: true`: o `index.d.ts` do `@zoom/meetingsdk` 6.10.5 declara `startScreenShare`, `setActiveSpeaker` e `mirrorVideo` sem tipo de retorno, o que o modo estrito recusa (TS7010). O código da própria sala continua checado contra essas declarações, e o `room/tsconfig.node.json` mantém `false`. Confira de novo a cada atualização do SDK.

## Documentação

Os documentos de engenharia ficam em inglês:

- [Fluxo de mudanças](docs/workflow.md): da branch ao PR na `dev` e ao job «Deploy main».
- [Infraestrutura](docs/infra.md): o Cloudflare, os ambientes de produção e beta, os workflows de deploy e os nomes dos segredos e variáveis.
- [Design system](docs/design-system.md): tokens, tipografia, componentes, estados e as regras de acessibilidade que eles seguem.
- [Registro de decisões](docs/decisions.md) e [docs/decisions/](docs/decisions/README.md), um arquivo por decisão desde 2026-12-22: as decisões datadas, com quem as tomou, inclusive o portão de lançamento (release gate) e o que está em aberto. As specs de lotes fechados ficam no histórico do git: a do login em `git show 5615f43:docs/specs/auth-login.md`, a do login no Supabase local em `git show 0876de5:docs/specs/local-supabase-login.md`, a da camada de autenticação em `git show 4ecd1a5:docs/specs/auth-layer.md` e a das ações da Gestão em `git show 53ef141:docs/specs/gestao-actions.md`.
- [Spec da aula ao vivo](docs/specs/live-class-zoom.md): o Zoom embutido, a sala, o handshake e os estados da página. Continua aberta até o teste na conta Zoom da OGLAB.
- [Segurança](SECURITY.md): como relatar uma falha em particular, o escopo e as regras para testar.
- [Como contribuir](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md).
- Contratos: as fixtures em `contracts/academy/v1/`, `contracts/session/v1/`, `contracts/admin/v1/`, `contracts/auth/v1/` (o 401 compartilhado e o 403 da troca de senha pendente) e `contracts/live/v1/`, uma por resposta e cenário de cada rota, cada pasta com o seu README quando tem um. O og-lab-be guarda cópias idênticas: uma mudança aqui é uma mudança de contrato.
