import { type Audience, coverColors, libraryLimits, type TextDetails } from '../api/libraryContract';

export interface DetailsErrors {
  readonly title?: string;
  readonly author?: string;
  readonly topic?: string;
  readonly description?: string;
}

const length = (value: string) => Array.from(value.normalize('NFC').trim()).length;

function field(form: FormData, name: string): string {
  const value = form.get(name);

  return typeof value === 'string' ? value.normalize('NFC').trim() : '';
}

/** The details the form holds, or the errors that keep it from being sent (contract, «Requests»). */
export function readDetailsForm(form: FormData, audience: Audience): { readonly details: TextDetails } | { readonly errors: DetailsErrors } {
  const title = field(form, 'title');
  const author = field(form, 'author');
  const topic = field(form, 'topic');
  const description = field(form, 'description');
  const cover = coverColors.find((color) => color === form.get('cover')) ?? 'verde';
  const errors: DetailsErrors = {
    ...(title === '' ? { title: 'Dê um título ao texto.' } : length(title) > libraryLimits.textTitle ? { title: `Até ${String(libraryLimits.textTitle)} caracteres.` } : {}),
    ...(length(author) > libraryLimits.author ? { author: `Até ${String(libraryLimits.author)} caracteres.` } : {}),
    ...(length(topic) > libraryLimits.topic ? { topic: `Até ${String(libraryLimits.topic)} caracteres.` } : {}),
    ...(length(description) > libraryLimits.description ? { description: `Até ${String(libraryLimits.description)} caracteres.` } : {}),
  };

  return Object.keys(errors).length > 0 ? { errors } : { details: { title, author, topic, description, cover, audience } };
}
