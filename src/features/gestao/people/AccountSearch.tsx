import { type SubmitEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../../components/Button';
import { TextField } from '../../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../../components/useFieldAlert';
import { gestaoPaths } from '../gestaoPaths';
import { readText, searchError } from '../inputRules';

interface AccountSearchProps {
  /** The term in the address, which the field starts from. */
  readonly search: string | null;
}

/**
 * «Buscar» by name or e-mail. The term goes to the app's address as `?busca=`, so Back and
 * Forward keep it (spec M7: hosting strips query strings from its logs); an empty term shows
 * every account again.
 */
export function AccountSearch({ search }: AccountSearchProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const term = readText(new FormData(event.currentTarget), 'busca').trim();
    const problem = searchError(term);

    flushSync(() => {
      setError(problem);
      fieldAlert.clear();
    });
    if (reportFirstInvalid([{ input: inputRef.current, error: problem }], fieldAlert.announceLater)) {
      return;
    }
    void navigate(term === '' ? gestaoPaths.people : `${gestaoPaths.people}?${new URLSearchParams({ busca: term }).toString()}`);
  };

  return (
    <form role="search" aria-label="Pessoas" noValidate onSubmit={handleSubmit} className="flex flex-wrap items-start gap-3">
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      {/* The key resets the field when Back or Forward changes the term in the address. */}
      <TextField
        key={search ?? ''}
        ref={inputRef}
        label="Buscar"
        name="busca"
        type="search"
        defaultValue={search ?? ''}
        autoComplete="off"
        spellCheck={false}
        hint="Nome ou e-mail, com pelo menos 2 caracteres."
        error={error}
        className="min-w-0 grow basis-64"
      />
      {/* Level with the input: the label above it takes 2rem. */}
      <Button type="submit" variant="secondary" className="mt-8">
        Buscar
      </Button>
      {search !== null && (
        <Link to={gestaoPaths.people} className="mt-8 rounded-sm py-3 font-semibold text-success-green underline underline-offset-4">
          Limpar busca
        </Link>
      )}
    </form>
  );
}
