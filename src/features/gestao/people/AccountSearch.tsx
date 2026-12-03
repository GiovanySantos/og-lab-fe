import { type SubmitEvent, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useNavigate } from 'react-router';

import { Button } from '../../../components/Button';
import { TextField } from '../../../components/TextField';
import { TextLink } from '../../../components/TextLink';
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
 * every account again. The field stays the same element throughout, so Enter keeps focus in it.
 */
export function AccountSearch({ search }: AccountSearchProps) {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();

  // Back and Forward change the term in the address: the field follows, unless the person is
  // typing in it.
  useEffect(() => {
    const input = inputRef.current;

    if (input !== null && input !== document.activeElement) {
      input.value = search ?? '';
    }
  }, [search]);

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

  // The link goes away with the term, so focus moves to the emptied field.
  const clearSearch = () => {
    const input = inputRef.current;

    setError(undefined);
    if (input !== null) {
      input.value = '';
      input.focus();
    }
  };

  return (
    /*
      Below sm the field takes the whole line and the buttons the next one; from sm they share
      one line that never wraps, level with the input (its label takes 2rem).
    */
    <form
      role="search"
      aria-label="Pessoas"
      noValidate
      onSubmit={handleSubmit}
      className="flex flex-wrap items-start gap-3 sm:flex-nowrap"
    >
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      <TextField
        ref={inputRef}
        label="Buscar"
        name="busca"
        type="search"
        defaultValue={search ?? ''}
        autoComplete="off"
        spellCheck={false}
        hint="Nome ou e-mail, com pelo menos 2 caracteres."
        error={error}
        className="min-w-0 grow basis-full sm:basis-64"
      />
      <Button type="submit" variant="secondary" className="shrink-0 sm:mt-8">
        Buscar
      </Button>
      {search !== null && (
        <TextLink to={gestaoPaths.people} onClick={clearSearch} className="shrink-0 sm:mt-8">
          Limpar busca
        </TextLink>
      )}
    </form>
  );
}
