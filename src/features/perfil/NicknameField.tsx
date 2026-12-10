import { type Ref, useId } from 'react';

import { fieldErrorClasses } from '../../components/fieldErrorClasses';
import { ReservedMessage } from '../../components/ReservedMessage';
import { HomeIcon } from '../inicio/homeIcons';

export const publicNicknameWarning =
  'Ele aparece nos seus diários, inclusive para quem lê pelo link sem entrar no OG Lab. Não use seu nome real nem dados que identifiquem você.';

interface NicknameFieldProps {
  readonly defaultValue?: string;
  readonly error?: string | undefined;
  readonly ref?: Ref<HTMLInputElement>;
  /** As `TextField`'s: `pill` on a green tile. */
  readonly errorTone?: 'plain' | 'pill';
  /** As `TextField`'s: every error the field can show, whose room is then kept from the start. */
  readonly errorMessages?: readonly string[] | undefined;
}

/**
 * «Apelido», with the «@» drawn before the input and, always visible under it, the warning that
 * the nickname is public, which describes the input (then the error, when there is one).
 */
export function NicknameField({ defaultValue = '', error, ref, errorTone = 'plain', errorMessages }: NicknameFieldProps) {
  const inputId = useId();
  const warningId = `${inputId}-aviso`;
  const errorId = `${inputId}-erro`;
  const invalid = error !== undefined;

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={inputId} className="font-semibold">
        Apelido
      </label>
      <div className="relative">
        <span aria-hidden="true" className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-green-gray">
          @
        </span>
        <input
          ref={ref}
          id={inputId}
          name="nickname"
          type="text"
          autoComplete="nickname"
          autoCapitalize="none"
          spellCheck={false}
          defaultValue={defaultValue}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={invalid ? `${warningId} ${errorId}` : warningId}
          className={`min-h-11.5 w-full min-w-0 rounded-[1.375rem] border bg-plant-black py-2 pr-4 pl-8 text-base text-off-white ${invalid ? 'border-alert-red' : 'border-action-green'}`}
        />
      </div>
      {errorMessages !== undefined ? (
        <ReservedMessage id={errorId} messages={errorMessages} message={error} messageClassName={fieldErrorClasses(errorTone)} />
      ) : (
        invalid && (
          <p id={errorId} className={fieldErrorClasses(errorTone)}>
            {error}
          </p>
        )
      )}
      <NicknameWarning id={warningId} />
    </div>
  );
}

/** The warning, always visible, that the nickname is public; also drawn while the profile loads. */
export function NicknameWarning({ id }: { readonly id?: string }) {
  return (
    <div id={id} className="flex items-start gap-2.5 rounded-[1.375rem] border border-og-gold/40 bg-plant-black/40 px-4 py-3 text-sm">
      <span className="mt-0.5 text-og-gold">
        <HomeIcon name="alert" size={18} />
      </span>
      <p>
        <strong>Seu @apelido é público.</strong> {publicNicknameWarning}
      </p>
    </div>
  );
}
