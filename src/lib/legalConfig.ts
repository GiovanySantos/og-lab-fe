import { hasExactKeys } from './json';

/**
 * Who operates this installation of OG Lab, for the privacy notice and the terms (LGPD art. 9 and
 * 41). OG Lab is open source, so none of it is in the repository: the hosting Worker reads it from
 * its own variables at runtime (worker/index.ts, docs/infra.md) and serves it here. Plain text
 * with no browser API, so the Worker and the page read the same values.
 */
export const legalConfigPath = '/app-config/legal';

/** Each field is `null` until the operator sets it. */
export interface LegalController {
  /** The company or person responsible for the data (controlador). */
  readonly name: string | null;
  /** Its CNPJ or CPF, as written. */
  readonly document: string | null;
  readonly address: string | null;
  /** The person in charge of data protection (encarregado). */
  readonly dpoName: string | null;
  /** Where people send requests about their data. */
  readonly privacyEmail: string | null;
}

export const legalControllerKeys = ['name', 'document', 'address', 'dpoName', 'privacyEmail'] as const;

/** The Worker's plain-text variables, set per environment outside the repository. */
export interface LegalVariables {
  readonly LEGAL_CONTROLLER_NAME?: string;
  readonly LEGAL_CONTROLLER_DOCUMENT?: string;
  readonly LEGAL_CONTROLLER_ADDRESS?: string;
  readonly LEGAL_DPO_NAME?: string;
  readonly LEGAL_PRIVACY_EMAIL?: string;
}

/** The Worker variable each field comes from. */
export const legalControllerVariables: Readonly<Record<keyof LegalController, keyof LegalVariables>> = {
  name: 'LEGAL_CONTROLLER_NAME',
  document: 'LEGAL_CONTROLLER_DOCUMENT',
  address: 'LEGAL_CONTROLLER_ADDRESS',
  dpoName: 'LEGAL_DPO_NAME',
  privacyEmail: 'LEGAL_PRIVACY_EMAIL',
};

/** Printable text up to 200 characters, with no control character; anything else counts as unset. */
function legalText(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }

  const text = value.trim();
  let printable = true;
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    printable &&= code >= 0x20 && code !== 0x7f;
  }
  return text.length > 0 && text.length <= 200 && printable ? text : null;
}

/** An e-mail address in its plain form, or nothing: it becomes a `mailto:` link. */
function legalEmail(value: unknown): string | null {
  const text = legalText(value);
  return text !== null && /^[^\s@<>"'()]+@[^\s@<>"'()]+\.[^\s@<>"'()]+$/.test(text) ? text : null;
}

function readField(key: keyof LegalController, value: unknown): string | null {
  return key === 'privacyEmail' ? legalEmail(value) : legalText(value);
}

/** Each field read from `valueOf`; an unset or malformed one is `null`. */
function controllerOf(valueOf: (key: keyof LegalController) => unknown): LegalController {
  return {
    name: readField('name', valueOf('name')),
    document: readField('document', valueOf('document')),
    address: readField('address', valueOf('address')),
    dpoName: readField('dpoName', valueOf('dpoName')),
    privacyEmail: readField('privacyEmail', valueOf('privacyEmail')),
  };
}

/** The Worker's answer, from its variables (`legalControllerVariables`). */
export function legalControllerFrom(variables: LegalVariables): LegalController {
  return controllerOf((key) => variables[legalControllerVariables[key]]);
}

/** The body of `GET /app-config/legal`, `{ "controller": { … } }`, or `null` when off its shape. */
export function parseLegalConfig(data: unknown): LegalController | null {
  if (!hasExactKeys(data, ['controller'])) {
    return null;
  }

  const controller = data['controller'];
  if (!hasExactKeys(controller, legalControllerKeys)) {
    return null;
  }

  const read = controllerOf((key) => controller[key]);
  return legalControllerKeys.every((key) => read[key] === controller[key]) ? read : null;
}
