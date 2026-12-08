# Segurança

O og-lab-fe é código aberto, e a segurança dele não depende de o código ser secreto: depende de os segredos e a infraestrutura ficarem fora do repositório e de o og-lab-be conferir cada pedido. Se você encontrou uma falha, obrigado por avisar com cuidado.

## Como relatar uma falha

**Não abra uma issue pública, um pull request ou uma discussão sobre a falha.** Relate em particular, pelo GitHub:

1. Abra a aba **Security** deste repositório.
2. Clique em **Report a vulnerability**.
3. Descreva o que encontrou, os passos para reproduzir, o impacto que você imagina e, se tiver, uma sugestão de correção.

Só os mantenedores veem o relato. Respondemos por lá assim que possível, combinamos a correção e, se você quiser, damos o crédito quando ela for publicada.

Uma falha no backend (sessão, permissões, banco de dados, envio de mídia) pertence ao [og-lab-be](https://github.com/GiovanySantos/og-lab-be) e deve ser relatada da mesma forma, no repositório dele. Na dúvida, relate aqui: nós encaminhamos.

## O que está no escopo

- Este repositório: o app (`src/`), a sala da aula ao vivo (`room/`), a configuração de build e de segurança (`config/`), os contratos (`contracts/`) e os workflows (`.github/`).
- As versões publicadas: a do `main`, em https://oglab.app.br, e a do `dev`, em https://beta.oglab.app.br. As regras abaixo valem para as duas: relate o que encontrar nelas, mas teste no seu ambiente local.

## Regras para testar

- Teste só no seu próprio ambiente local, pelo README, com o modo simulado (`npm run dev`) ou com o og-lab-be e o Supabase rodando na sua máquina.
- Não teste contra a comunidade em produção, nem contas, dados ou mídias de outras pessoas, e não tente negar o serviço.
- Se encontrar dados de outra pessoa, pare, não guarde nem compartilhe nada, e conte no relato.

Quem segue essas regras e relata em particular age de boa-fé, e assim será tratado.

## O que o projeto já faz

- Nenhum segredo no repositório nem no cliente: o build falha se uma chave do Supabase ou um texto com cara de JWT chegar ao `dist/` (`npm run test:dist`), e o app só aceita uma variável `VITE_` pública.
- CI em todo pull request, inclusive de forks, sem segredos e sem scripts de instalação: lint, tipos, testes com piso de cobertura, auditoria dos builds, `npm audit`, revisão de dependências novas e CodeQL.
- As GitHub Actions fixadas por hash, e o Dependabot propondo atualizações toda semana, só de versões com pelo menos 7 dias de publicadas.
- Nenhuma indexação: `robots.txt` bloqueando todos os robôs (com os de IA listados um a um), o cabeçalho `X-Robots-Tag` e a meta `robots` em toda página, conferidos no build pelo `test:dist`.
- Uma CSP versionada neste repositório (`config/securityHeaders.ts` e `room/config/roomCsp.ts`), e o SDK do Zoom isolado na sala, numa origem própria.
