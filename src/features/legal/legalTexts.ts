import type { LegalController } from '../../lib/legalConfig';

/**
 * The versions in force of the terms of use and the privacy notice: their publication dates.
 * og-lab-be pins the same pair (`currentLegalVersions`, contracts/profile/v1, reading 14); a new
 * text changes both repositories together, and every member accepts again.
 */
export const legalVersions = { termsVersion: '2026-12-29', privacyVersion: '2027-01-01' } as const;

/** A paragraph, or a list of short items. */
export type LegalBlock = { readonly kind: 'paragraph'; readonly text: string } | { readonly kind: 'list'; readonly items: readonly string[] };

export interface LegalSection {
  readonly heading: string;
  readonly blocks: readonly LegalBlock[];
}

export interface LegalDocument {
  readonly title: string;
  /** The version's date, as the page shows it: «29/12/2026». */
  readonly versionLabel: string;
  readonly intro: string;
  readonly sections: readonly LegalSection[];
}

/** What the pages show for a field the operator has not set yet. */
export const unsetLegalText = 'a informar';

function paragraph(text: string): LegalBlock {
  return { kind: 'paragraph', text };
}

function list(...items: string[]): LegalBlock {
  return { kind: 'list', items };
}

function dateLabel(version: string): string {
  const [year, month, day] = version.split('-');
  return `${day ?? ''}/${month ?? ''}/${year ?? ''}`;
}

function valueOr(value: string | null): string {
  return value ?? unsetLegalText;
}

/**
 * The health reminder: the same for everyone, never aimed at a person, never asking about health
 * (owner, 2026-12-21: welcome every member without validating or encouraging any use).
 */
export const healthReminder =
  'O OG Lab é um espaço de troca entre adultos e não dá orientação de saúde. Evite escrever dados de saúde seus ou de outras pessoas.';

/** «Aviso de privacidade», the privacy notice of /privacidade. */
export function privacyNotice(controller: LegalController): LegalDocument {
  const email = valueOr(controller.privacyEmail);

  return {
    title: 'Aviso de privacidade',
    versionLabel: dateLabel(legalVersions.privacyVersion),
    intro:
      'Este aviso explica, em linguagem simples, quais dados seus o OG Lab usa, para quê, com quem e por quanto tempo, e como você exerce seus direitos pela Lei Geral de Proteção de Dados (LGPD, Lei 13.709/2018).',
    sections: [
      {
        heading: 'Quem cuida dos seus dados',
        blocks: [
          paragraph(
            'O OG Lab é um software livre. Quem decide como os dados desta instalação são usados, o controlador, é quem a opera:',
          ),
          list(
            `Controlador: ${valueOr(controller.name)}`,
            `CNPJ ou CPF: ${valueOr(controller.document)}`,
            `Endereço: ${valueOr(controller.address)}`,
            `Encarregado de dados (DPO): ${valueOr(controller.dpoName)}`,
            `E-mail para assuntos de privacidade: ${email}`,
          ),
        ],
      },
      {
        heading: 'Quais dados usamos e por quê',
        blocks: [
          list(
            'Conta: e-mail, nome, @apelido, pronome e a senha, guardada só como código que não se desfaz. Servem para você entrar e participar da comunidade.',
            'O que você escreve e envia: diários, mensagens, discussões e fotos. É o próprio serviço da comunidade.',
            'Biblioteca: o ponto onde você parou em cada texto e os trechos que você marca, com a cor, a nota e o tópico que escolher. Quando você transforma um trecho em cartão de revisão, guardamos também a palavra escondida, a data da próxima revisão, quantos cartões você respondeu em cada dia e a sua meta diária. Não guardamos quanto tempo você lê. O app mostra suas marcações, notas e revisões só a você: nem quem escreveu o texto nem a equipe, na Gestão, conseguem vê-las, e elas só saem na exportação dos seus próprios dados. Baixar o caderno e ouvir um capítulo acontecem no seu aparelho, e o OG Lab não recebe nada disso.',
            'Fotos: antes de guardar, apagamos todos os metadados do arquivo, como localização (GPS), aparelho e data. Fica só a imagem.',
            'Sessões: quando cada acesso começou e terminou. A lei (Marco Civil da Internet) pede que guardemos esse registro.',
            'Atividade: os dias em que você abriu o app e o que viu em cada dia, só a data, sem hora nem aparelho. Serve para medir se a comunidade está ativa. Você pode desligar isso no Perfil.',
            'Moderação e auditoria: denúncias, decisões da equipe e o registro de quem da equipe fez o quê. Servem para manter a comunidade segura.',
            'Aula ao vivo: o Zoom recebe só o seu @apelido e um e-mail que não é o seu, criado para isso.',
            'Aulas gravadas da Academia: guardamos, para cada aula que você abre, o ponto em que parou, o ponto mais distante a que chegou e se a concluiu, e quando você conclui um curso. Usamos isso para você continuar de onde parou, liberar os módulos seguintes, somar o XP e, só em números agregados, medir como os cursos são usados; ninguém vê quais aulas você assistiu. Para mestres que enviam aulas, guardamos também os pedidos de envio, os vídeos e o aceite do termo de cessão.',
            'Aulas ao vivo da Academia: o áudio, o vídeo e a tela que você liga numa aula passam ao vivo pela Cloudflare e não são gravados nem guardados; quem está na sala vê só o seu @apelido. Guardamos apenas a sua presença (quando entrou e saiu da sala e se ligou a câmera ou compartilhou a tela), para dar o XP de presença e contar o uso da Academia de forma agregada. Também guardamos os lembretes que você pede («Lembrar» e «Me avise da próxima»).',
            'Canais de voz: quando você liga o microfone numa sala, sua voz vai ao vivo para a Cloudflare, que a repassa só a quem está na sala. Nada é gravado nem guardado, e quem está na sala vê o seu @apelido enquanto você estiver nela.',
            'Erros do app: o tipo do erro e a página onde ele aconteceu, nunca o que você digitou.',
            'Relatos de problemas: quando você envia um relato, guardamos o que você escreveu, a imagem que anexou e um registro automático para entender o problema: a página, o navegador, o sistema, a tela, a conexão e os seus últimos passos no app (telas abertas, botões tocados, respostas do servidor e erros). Nunca guardamos o que você digitou em outros campos, suas senhas ou suas mensagens. Antes de enviar, você vê tudo o que vai junto, e só a equipe lê.',
          ),
        ],
      },
      {
        heading: 'Bases legais',
        blocks: [
          paragraph(
            'Usamos seus dados para cumprir o que combinamos com você nos Termos de uso (LGPD, art. 7º, V), para cumprir a lei (art. 7º, II), para nos defender se for preciso (art. 7º, VI) e, nas métricas de atividade, na segurança e na correção de erros, pelo nosso legítimo interesse (art. 7º, IX), sempre do jeito menos invasivo e com a opção de você se opor.',
          ),
        ],
      },
      {
        heading: 'O que não fazemos',
        blocks: [
          list(
            'Não vendemos nem alugamos seus dados.',
            'Não usamos anúncios, rastreadores ou ferramentas de análise de terceiros.',
            'Não perguntamos sobre sua saúde nem sobre o uso de qualquer substância.',
            'Nada do OG Lab aparece em buscadores: as páginas pedem para não ser indexadas.',
          ),
        ],
      },
      {
        heading: 'Dados sensíveis',
        blocks: [
          paragraph(
            'O app não pede dados de saúde. Mesmo assim, o que você escreve num diário pode revelar algo sobre você. Por isso pedimos que você evite escrever dados de saúde seus ou de outras pessoas e que não mostre rostos, placas ou endereços nas fotos. Os diários são vistos só por membros.',
          ),
        ],
      },
      {
        heading: 'Com quem compartilhamos',
        blocks: [
          paragraph('Só com empresas que processam dados por nossa conta (operadores), e só o necessário:'),
          list(
            'Supabase: banco de dados e login, em São Paulo.',
            'Cloudflare: hospedagem, proteção contra ataques, armazenamento das fotos e dos vídeos das aulas gravadas, e transmissão da voz nos canais e do áudio, do vídeo e da tela nas aulas ao vivo, sem gravar. A Cloudflare também roda no site um script de segurança que detecta robôs pelo navegador (JS Detections) e pode gravar um cookie técnico para isso.',
            'Zoom: aulas ao vivo, com seu @apelido e um e-mail que não é o seu.',
            'Resend: envio de e-mails da conta, como a recuperação de senha.',
          ),
          paragraph('Também podemos entregar dados a uma autoridade, mas só quando a lei obrigar, por ordem judicial.'),
        ],
      },
      {
        heading: 'Dados fora do Brasil',
        blocks: [
          paragraph(
            'As fotos e os vídeos das aulas gravadas ficam guardados na Cloudflare, no leste da América do Norte. O Zoom, a Resend e a rede da Cloudflare também tratam dados fora do Brasil. Essas transferências seguem o art. 33 da LGPD, com as cláusulas-padrão da Autoridade Nacional de Proteção de Dados (ANPD) nos contratos dos operadores.',
          ),
        ],
      },
      {
        heading: 'Por quanto tempo guardamos',
        blocks: [
          list(
            'Conta e o que você escreveu: enquanto a conta existir.',
            'Marcações, notas e revisões da Biblioteca: enquanto a conta existir, até você apagá-las ou até o texto ser apagado.',
            'Atividade: 120 dias.',
            'Inscrição numa aula ao vivo: 120 dias depois da aula.',
            'Presença numa aula ao vivo da Academia: 120 dias depois da aula.',
            'Progresso nas aulas gravadas: enquanto a conta existir. Vem na exportação dos seus dados e é apagado com a conta.',
            'Lembretes de aulas ao vivo: até você desmarcá-los ou apagar a conta.',
            'Sessões: 6 meses depois do fim.',
            'Denúncias: 1 ano depois de resolvidas.',
            'Relatos de problemas: 180 dias depois de enviados.',
            'Registro de auditoria da equipe: 5 anos, sem ligação com você depois que sua conta for apagada.',
            'Fotos enviadas e não usadas: 24 horas.',
          ),
          paragraph(
            'Quando você exclui sua conta, ou quando ela é banida e o banimento não é revisto, tudo é apagado em 7 dias, fotos incluídas. Entrar de novo antes disso cancela a exclusão que você pediu. A administração do OG Lab também pode apagar uma conta na hora, sem esperar os 7 dias. Nesse caso a conta e tudo o que ela tem são apagados de vez, e as fotos saem do armazenamento em até 1 hora. Fica só um registro de que uma conta foi apagada e por quem da equipe, sem nenhum dado da conta apagada.',
          ),
        ],
      },
      {
        heading: 'Seus direitos',
        blocks: [
          paragraph('Você pode, a qualquer momento:'),
          list(
            'Baixar todos os seus dados no Perfil, em «Baixar meus dados».',
            'Deixar de contar sua atividade nas métricas, no Perfil.',
            'Corrigir seu nome, @apelido e pronome no Perfil.',
            `Excluir sua conta e tudo o que ela tem, no Perfil, em «Excluir minha conta». Se preferir não esperar os 7 dias, peça pelo e-mail ${email} que apagamos na hora.`,
            `Pedir qualquer outra coisa sobre seus dados pelo e-mail ${email}. Respondemos em até 15 dias.`,
          ),
          paragraph('Se achar que não foi atendido, você pode reclamar à ANPD, em gov.br/anpd.'),
        ],
      },
      {
        heading: 'Segurança',
        blocks: [
          paragraph(
            'Tudo trafega criptografado. Só o sistema do OG Lab acessa o banco, com o mínimo de permissão. A equipe vê só o que precisa para moderar. Se houver um incidente que possa trazer risco a você, avisamos você e a ANPD em até 3 dias úteis.',
          ),
        ],
      },
      {
        heading: 'Idade',
        blocks: [paragraph('O OG Lab é só para maiores de 18 anos. Não aceitamos contas de crianças ou adolescentes.')],
      },
      {
        heading: 'Mudanças neste aviso',
        blocks: [
          paragraph(
            'Quando este aviso mudar, a data no topo muda e pedimos que você leia e aceite de novo antes de continuar.',
          ),
        ],
      },
    ],
  };
}

/** «Termos de uso», the terms of /termos. */
export function termsOfUse(controller: LegalController): LegalDocument {
  return {
    title: 'Termos de uso',
    versionLabel: dateLabel(legalVersions.termsVersion),
    intro: `Estes termos são o combinado entre você e ${valueOr(controller.name)}, que opera esta instalação do OG Lab. Ao aceitar, você concorda com eles e com o Aviso de privacidade.`,
    sections: [
      {
        heading: 'O que é o OG Lab',
        blocks: [
          paragraph(
            'Uma comunidade privada e fechada, só para adultos, de troca de experiências entre membros. As contas são criadas pela equipe; não há cadastro aberto.',
          ),
        ],
      },
      {
        heading: 'Quem pode participar',
        blocks: [
          paragraph(
            'Só maiores de 18 anos. Ao aceitar estes termos, você declara que tem 18 anos ou mais. Se soubermos que alguém tem menos, a conta é excluída.',
          ),
        ],
      },
      {
        heading: 'Saúde e legalidade',
        blocks: [
          list(
            'O OG Lab não dá orientação médica e não indica, valida nem incentiva o uso de cannabis para fins medicinais ou de qualquer outra substância.',
            'O que os membros escrevem é a experiência de cada um, não recomendação do OG Lab.',
            'Para qualquer questão de saúde, procure um profissional habilitado.',
            'Respeite a lei brasileira. O OG Lab não é lugar para comprar, vender ou trocar substâncias.',
          ),
        ],
      },
      {
        heading: 'Sua conta',
        blocks: [
          list(
            'A conta é pessoal: não compartilhe sua senha.',
            'Você aparece para os membros pelo seu @apelido; seu nome só membros veem.',
            'Você responde pelo que fizer com a sua conta.',
          ),
        ],
      },
      {
        heading: 'Como se comportar',
        blocks: [
          paragraph('Siga as Regras da comunidade, publicadas no Início. Não é permitido:'),
          list(
            'Publicar conteúdo ilegal ou que incentive crimes.',
            'Assediar, ameaçar ou discriminar qualquer pessoa.',
            'Expor dados de outras pessoas, como nome, endereço, rosto ou dados de saúde, sem que elas concordem.',
            'Fazer propaganda ou vender qualquer coisa fora dos espaços de parceiros.',
            'Tentar burlar a segurança do app ou acessar o que não é seu.',
          ),
        ],
      },
      {
        heading: 'O que você publica',
        blocks: [
          paragraph(
            'O que você escreve e envia continua sendo seu. Você só nos autoriza a guardar e mostrar esse conteúdo aos membros enquanto ele estiver no OG Lab. Você pode editar e apagar o que publicou, e a equipe pode remover o que descumprir estes termos ou as regras.',
          ),
        ],
      },
      {
        heading: 'Moderação',
        blocks: [
          paragraph(
            'Membros podem denunciar conteúdos. A equipe analisa e pode remover conteúdo, suspender ou banir uma conta. Uma conta banida é excluída em 7 dias se o banimento não for revisto. Em casos graves, a administração pode apagar uma conta na hora e de vez, sem o prazo de 7 dias.',
          ),
        ],
      },
      {
        heading: 'Sair do OG Lab',
        blocks: [
          paragraph(
            'Você pode excluir sua conta quando quiser, no Perfil. Ela e tudo o que ela tem são apagados em 7 dias; entrar de novo antes disso cancela o pedido. Antes, se quiser, baixe seus dados. Se preferir, peça pelo e-mail de contato que a administração apaga a conta na hora.',
          ),
        ],
      },
      {
        heading: 'Disponibilidade',
        blocks: [
          paragraph(
            'Fazemos o possível para o OG Lab funcionar bem, mas ele pode ficar fora do ar para manutenção ou por falhas. Avisamos as mudanças importantes no Início.',
          ),
        ],
      },
      {
        heading: 'Mudanças nestes termos',
        blocks: [
          paragraph(
            'Quando estes termos mudarem, a data no topo muda e pedimos que você leia e aceite de novo antes de continuar.',
          ),
        ],
      },
      {
        heading: 'Contato e lei aplicável',
        blocks: [
          paragraph(
            `Dúvidas: ${valueOr(controller.privacyEmail)}. Estes termos seguem a lei brasileira.`,
          ),
        ],
      },
    ],
  };
}
