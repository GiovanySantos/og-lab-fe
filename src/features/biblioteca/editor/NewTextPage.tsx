import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../../components/Button';
import { fieldErrorClasses } from '../../../components/fieldErrorClasses';
import { PageHeader } from '../../../components/PageHeader';
import { Tile } from '../../../components/Tile';
import { isContractError } from '../../../lib/httpErrors';
import { libraryApi, refreshLibrary } from '../api/libraryApi';
import { type CoverColor, libraryErrors } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { textOnlyNote } from '../libraryText';
import { type DetailsErrors, readDetailsForm } from './detailsForm';
import { AudienceFields } from './AudienceFields';
import { TextDetailsFields } from './TextDetailsFields';

/** Why a new text was not created, in pt-BR; the server's text is never shown. */
function createFailure(error: unknown): string {
  if (isContractError(error, 409, libraryErrors.nicknameRequired)) {
    return 'nickname';
  }
  if (isContractError(error, 403, libraryErrors.forbidden)) {
    return 'Você não pode criar textos na Biblioteca.';
  }
  return 'Não foi possível criar o texto. Tente de novo.';
}

/**
 * «Escrever texto» (the plan's phase 3): a Professor names the text, picks its cover and goes on
 * to write it chapter by chapter. Sending a file comes with phase 4; the line that the Biblioteca
 * keeps only text is already here.
 */
export function NewTextPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const formId = useId();
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [cover, setCover] = useState<CoverColor>('verde');
  const [title, setTitle] = useState('');
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const submit = (form: FormData) => {
    const read = readDetailsForm(form, null);

    setFailure(null);
    if ('errors' in read) {
      setErrors(read.errors);
      return;
    }
    setErrors({});
    setPending(true);
    libraryApi.createText({ ...read.details, source: 'app' }).then(
      (created) => {
        refreshLibrary(queryClient);
        void navigate(bibliotecaPaths.edit(created.id));
      },
      (error: unknown) => {
        setPending(false);
        setFailure(createFailure(error));
      },
    );
  };

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      <title>Escrever texto · Biblioteca · OGLAB</title>
      <PageHeader title="Escrever texto" subtitle="Crie o texto direto no app, capítulo por capítulo." back={{ to: bibliotecaPaths.mine, label: 'Voltar à Biblioteca' }} />
      <Tile tone="dark" label="Sobre o texto" className="md:min-h-0 md:flex-1 md:scroll-inside">
        <form
          id={formId}
          noValidate
          className="flex max-w-2xl flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit(new FormData(event.currentTarget));
          }}
        >
          <p className="rounded-xl bg-plant-black/25 p-3 text-sm">{textOnlyNote}</p>
          <TextDetailsFields errors={errors} cover={cover} onCover={setCover} previewTitle={title} onTitle={setTitle} />
          <AudienceFields initial={null} error={errors.audience} />
          <p className="text-sm text-green-gray">O texto só aparece para os leitores depois que você publicar.</p>
          {failure !== null && (
            <p role="alert" className={fieldErrorClasses()}>
              {failure === 'nickname' ? (
                <>
                  Defina seu apelido antes de criar um texto.{' '}
                  <Link to="/perfil" className="underline">
                    Ir para o Perfil
                  </Link>
                </>
              ) : (
                failure
              )}
            </p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Button type="submit" unavailable={pending}>
              {pending ? 'Criando…' : 'Criar e escrever'}
            </Button>
          </div>
        </form>
      </Tile>
    </div>
  );
}
