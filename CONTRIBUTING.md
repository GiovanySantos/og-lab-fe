# Como contribuir

Obrigado pelo interesse no og-lab-fe, o frontend do OG Lab. Ele funciona junto
com o backend, o [og-lab-be](https://github.com/GiovanySantos/og-lab-be); os
dois repositórios são públicos.

## Antes de começar

- Leia o [README](README.md) para rodar o projeto na sua máquina, com o modo
  simulado (`npm run dev`) ou com o og-lab-be rodando junto.
- Leia o [AGENTS.md](AGENTS.md): são as regras do projeto, para pessoas e para
  agentes de IA.
- Siga o fluxo de mudança em [docs/workflow.md](docs/workflow.md): branch a
  partir da `dev`, pull request contra a `dev`, nunca contra o `main`.
- Veja as decisões já tomadas em [docs/decisions/](docs/decisions/README.md)
  (uma por arquivo, desde 2026-12-22) e em [docs/decisions.md](docs/decisions.md)
  (as anteriores) antes de propor mudar uma delas.
- Para qualquer tela, siga o [design system](docs/design-system.md): tokens,
  componentes, estados, foco e as regras de acessibilidade. O desktop importa
  tanto quanto o celular.

## Como propor uma mudança

1. Para uma mudança grande (uma tela ou rota nova, uma mudança de arquitetura,
   de contrato ou de dependência), abra uma issue primeiro e espere a conversa
   antes de escrever o código.
2. Para uma correção pequena, pode abrir o pull request direto.
3. Crie a branch a partir da `origin/dev`, com um assunto só por branch.
4. Mude os testes junto com o código, sem baixar os pisos de cobertura, e rode,
   antes de abrir ou atualizar o pull request:

   ```sh
   npm run check
   ```

   Ele roda o que o CI roda: lint, tipos, testes com cobertura e build do app
   e da sala da aula ao vivo, e depois o `test:dist`. A sala é um pacote à
   parte, em `room/`, com as próprias dependências (`npm --prefix room ci`) e
   o SDK do Zoom só nela; uma mudança ali segue as mesmas regras.
5. Abra o pull request contra a `dev` preenchendo o
   [modelo de pull request](.github/PULL_REQUEST_TEMPLATE.md), em inglês, com
   a resposta sobre dados pessoais e a declaração de uso de IA.

O texto que a pessoa usuária vê fica em português do Brasil. Código, testes,
commits, documentação técnica e pull requests ficam em inglês; só o README,
este arquivo e o [código de conduta](CODE_OF_CONDUCT.md) ficam em português.

## Mudanças de contrato: os dois repositórios

Os contratos da API pertencem a este repositório, em `contracts/`; o
[og-lab-be](https://github.com/GiovanySantos/og-lab-be) guarda cópias
idênticas, byte a byte. Uma mudança de contrato começa aqui, num pull request
que muda `contracts/`, o validador e os mocks (`src/mocks/`); o og-lab-be
copia os arquivos num pull request próprio, e os dois pull requests entram
juntos. O passo a passo está na seção
[«Changes that span og-lab-fe and og-lab-be»](docs/workflow.md#9-changes-that-span-og-lab-fe-and-og-lab-be)
do `docs/workflow.md`.

## Segurança

Nunca abra uma issue, pull request ou discussão pública sobre uma
vulnerabilidade. Siga o [SECURITY.md](SECURITY.md) e reporte em particular pela
aba **Security** do repositório.

## Conduta

Quem participa do projeto segue o [código de conduta](CODE_OF_CONDUCT.md).
