import { type MediaEnv, type MediaSpace, type SpaceDecision, type SpaceState, spaceCeilingLimits } from '../../media/api/mediaContract';

/*
 * The words of «Imagens e vídeos» (media v1, reading 8): sizes in decimal gigabytes, as the free
 * tier counts them, the state in a sentence, and the new ceiling's rule.
 */

const bytesPerGigabyte = 1_000_000_000;

/** The free tier's ceiling of each environment, in GB, for the field's hint (reading 8). */
const freeCeilingGigabytes: Readonly<Record<MediaEnv, number>> = { prod: 9, beta: 1 };

const gigabyteNumber = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/** «8,2 GB», «9 GB»: decimal gigabytes with at most one decimal, in pt-BR. */
export function formatGigabytes(bytes: number): string {
  return `${gigabyteNumber.format(bytes / bytesPerGigabyte)} GB`;
}

/** «Produção» or «Beta». */
export function envLabel(env: MediaEnv): string {
  return env === 'prod' ? 'Produção' : 'Beta';
}

/**
 * The share of the ceiling in use, rounded down, so a space under 90 % never reads «90%». It can
 * pass 100 when the ceiling was lowered under what is already kept.
 */
export function spacePercent(space: MediaSpace): number {
  return Math.floor((space.usedBytes / space.ceilingBytes) * 100);
}

/** «Produção: 8,2 GB de 9 GB» */
export function usageLine(space: MediaSpace): string {
  return `${envLabel(space.env)}: ${formatGigabytes(space.usedBytes)} de ${formatGigabytes(space.ceilingBytes)}`;
}

/** The toast after a decision. */
export const spaceSavedMessage = 'Decisão salva.';

export const spaceChips: Readonly<Record<SpaceState, string>> = {
  open: 'Envios liberados',
  warning: 'Perto do limite',
  paused: 'Envios pausados',
};

const openSentence = 'Com 80% do teto, a equipe é avisada; com 90%, novos envios param até um admin liberar.';

/** What the state means, after the usage line, for each state the space can be in at `percent`. */
function sentences(percent: number): Readonly<Record<SpaceState | 'held', string>> {
  const share = `${String(percent)}% do teto`;
  return {
    open: openSentence,
    warning: `${share}. Com 90%, novos envios param até um admin liberar.`,
    paused: `${share}: novas fotos e vídeos estão pausados. O que já foi enviado continua visível.`,
    held: `${share}: um admin pausou o envio de novas fotos e vídeos. O que já foi enviado continua visível.`,
  };
}

/** The sentence for the space's state; a hold by an admin is said as such. */
export function stateSentence(space: MediaSpace): string {
  const options = sentences(spacePercent(space));
  return space.state === 'paused' && space.held ? options.held : options[space.state];
}

/** Every sentence the tile can show at the space's numbers, so its line keeps the room of the longest. */
export function stateSentences(space: MediaSpace): readonly string[] {
  return Object.values(sentences(spacePercent(space)));
}

/** «Até 9 GB fica no plano grátis. Um teto maior pode gerar cobrança.» */
export function ceilingHint(env: MediaEnv): string {
  return `Até ${String(freeCeilingGigabytes[env])} GB fica no plano grátis. Um teto maior pode gerar cobrança.`;
}

/** The ceiling as the field shows it: «9», «8,5». */
export function ceilingFieldValue(bytes: number): string {
  return gigabyteNumber.format(bytes / bytesPerGigabyte);
}

export const ceilingErrorMessages = [
  'Informe o novo teto em GB.',
  'Use só números, como 9 ou 9,5.',
  'Use um teto de 1 a 100 GB.',
] as const;

/** The new ceiling typed in GB, read: whole bytes, or the field's error in pt-BR. */
export function readCeiling(value: string): { readonly bytes: number } | { readonly error: string } {
  const text = value.trim().replace(',', '.');

  if (text === '') {
    return { error: ceilingErrorMessages[0] };
  }
  if (!/^\d+(\.\d+)?$/.test(text)) {
    return { error: ceilingErrorMessages[1] };
  }

  const bytes = Math.round(Number(text) * bytesPerGigabyte);
  return bytes < spaceCeilingLimits.min || bytes > spaceCeilingLimits.max ? { error: ceilingErrorMessages[2] } : { bytes };
}

const decisionInstant = new Intl.DateTimeFormat('pt-BR', {
  timeZone: 'America/Sao_Paulo',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** «22/12, 10:12», in Brasília time. */
export function formatDecisionInstant(instant: string): string {
  return decisionInstant.format(new Date(instant));
}

/** «Última decisão: Bruno Lima em 22/12, 10:12, teto de 9 GB.», or «Nenhuma decisão ainda.». */
export function decisionLine(decision: SpaceDecision | null): string {
  if (decision === null) {
    return 'Nenhuma decisão ainda.';
  }
  const who = decision.by === '' ? 'um admin sem nome' : decision.by;
  const hold = decision.held ? ', envios pausados' : '';
  return `Última decisão: ${who} em ${formatDecisionInstant(decision.at)}, teto de ${formatGigabytes(decision.ceilingBytes)}${hold}.`;
}
