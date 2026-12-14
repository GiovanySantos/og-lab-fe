import { normalizeName } from '../inputRules';
import { courseDescriptionMax, courseTitleMax, lessonTitleMax } from './coursesContract';

/**
 * The inputs' rules (`contracts/academy/v1/README.md`, «Requests»), checked before any request
 * so the person reads a pt-BR message instead of the backend's 400, which checks them again.
 */

const invisibleCharacter = /[\p{Cc}\p{Cf}]/u;

const tooLong = (max: number) => `Use no máximo ${String(max)} caracteres.`;
const titleInvisible = 'Tire do nome os caracteres invisíveis ou de controle.';
const descriptionInvisible = 'Tire da descrição os caracteres invisíveis ou de controle.';
const courseTitleMissing = 'Informe o nome do curso.';
const lessonTitleMissing = 'Informe o título da aula.';
const linkMissing = 'Cole o link do vídeo no Google Drive.';
const linkInvalid =
  'Este não é o link de um arquivo do Google Drive. No Drive, use «Compartilhar» e depois «Copiar link».';
/** A link the server has not read yet. */
export const linkUnchecked = 'Verifique o link antes de salvar.';

/** Every error each field can show, whose room the dialog keeps (design-system.md, «Layout stability»). */
export const courseTitleMessages: readonly string[] = [courseTitleMissing, tooLong(courseTitleMax), titleInvisible];
export const courseDescriptionMessages: readonly string[] = [tooLong(courseDescriptionMax), descriptionInvisible];
export const lessonTitleMessages: readonly string[] = [lessonTitleMissing, tooLong(lessonTitleMax), titleInvisible];
export const videoLinkMessages: readonly string[] = [linkMissing, linkInvalid, linkUnchecked];

function titleError(value: string, max: number, missing: string): string | undefined {
  const title = normalizeName(value);

  if (title === '') {
    return missing;
  }
  if (Array.from(title).length > max) {
    return tooLong(max);
  }
  return invisibleCharacter.test(title) ? titleInvisible : undefined;
}

export function courseTitleError(value: string): string | undefined {
  return titleError(value, courseTitleMax, courseTitleMissing);
}

export function lessonTitleError(value: string): string | undefined {
  return titleError(value, lessonTitleMax, lessonTitleMissing);
}

/** The description as it is sent: one line, whatever breaks were typed or pasted. */
export function cleanDescription(value: string): string {
  return normalizeName(value.replace(/\s+/gu, ' '));
}

export function courseDescriptionError(value: string): string | undefined {
  const description = cleanDescription(value);

  if (Array.from(description).length > courseDescriptionMax) {
    return tooLong(courseDescriptionMax);
  }
  return invisibleCharacter.test(description) ? descriptionInvisible : undefined;
}

const driveFileLink = /^https:\/\/drive\.google\.com\/(?:file\/d\/|open\?id=)[\w-]{10,100}(?:[/?#&].*)?$/;

/** A Drive file's link, as «Copiar link» gives it; a folder's or a document's is refused. */
export function videoLinkError(value: string): string | undefined {
  const link = value.trim();

  if (link === '') {
    return linkMissing;
  }
  return link.length <= 500 && driveFileLink.test(link) ? undefined : linkInvalid;
}
