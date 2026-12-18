import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type SubmitEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { RequestAlert } from '../../components/ConfirmDialog';
import { PageTitle } from '../../components/PageTitle';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { partnerOwnerApi, refreshMySpaces, storeOwnSpace, useMySpaces } from './api/partnerOwnerApi';
import {
  type MySpaces,
  type PartnerSection,
  type PartnerSectionId,
  isPartnerRefusal,
  partnerFailureMessage,
  partnerFailureTexts,
  partnerLimits,
  partnerTextError,
} from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { sectionRoles } from './spaceText';
import { textMessages } from './spaceFields';

const failureMessages: readonly string[] = Object.values(partnerFailureTexts);

/** A shortcut of the Parceiros entrance, on the page: the secondary button's tonal pill. */
export const shortcutClasses =
  'inline-flex min-h-11 items-center rounded-[1.375rem] border border-transparent bg-off-white/12 px-4 text-sm font-semibold hover:bg-off-white/20';

/**
 * The way into «Meu espaço» from `GET /partners/mine`, above the Parceiros entrance: a link to each
 * of the reader's spaces and, when `canCreateIn` names a section, «Criar meu espaço». Nothing while
 * it loads, fails or has nothing to offer, so a member without a partner function never sees it.
 */
export function MySpaceLinks({ className = '' }: { readonly className?: string }) {
  const mine = useMySpaces();

  if (mine.data === undefined || (mine.data.spaces.length === 0 && mine.data.canCreateIn.length === 0)) {
    return null;
  }
  return (
    <nav aria-label="Meu espaço" className={`flex flex-wrap gap-2 ${className}`}>
      {mine.data.spaces.map((space) => (
        <Link
          key={space.id}
          to={parceirosPaths.mySpace(space.id)}
          className={shortcutClasses}
        >
          Meu espaço: {space.draft.name}
        </Link>
      ))}
      {mine.data.canCreateIn.length > 0 && (
        <Link
          to={parceirosPaths.newSpace}
          className="inline-flex min-h-11 items-center rounded-[1.375rem] border border-transparent bg-success-green px-4 text-sm font-semibold text-plant-black hover:bg-botanical-green"
        >
          Criar meu espaço
        </Link>
      )}
    </nav>
  );
}

/**
 * «Criar meu espaço» at `/parceiros/novo-espaco`: the reader's spaces, and the form that opens a
 * new one in a section of `canCreateIn` with its name, headline and description. The space is
 * created as a draft (`editing`, unpublished), and the editor opens on it.
 */
export function NewSpacePage() {
  const mine = useMySpaces();

  return (
    <>
      <title>Criar meu espaço · OGLAB</title>
      <PageTitle className="sr-only">Criar meu espaço</PageTitle>
      {mine.isPending ? (
        <div role="status" className="mt-6 flex flex-col gap-2.5 md:mt-0">
          <span className="sr-only">Carregando seus espaços…</span>
          <TilePlaceholder className="h-56" />
        </div>
      ) : mine.isError ? (
        <Tile tone="dark" label="Criar meu espaço" className="mt-6 md:mt-0 md:flex-1">
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title="Não foi possível carregar seus espaços."
            hint="Tente de novo em alguns segundos."
          >
            <Button
              variant="secondary"
              onClick={() => {
                void mine.refetch();
              }}
            >
              Tentar novamente
            </Button>
          </BodyState>
        </Tile>
      ) : (
        <SpacesAndForm mine={mine.data} />
      )}
    </>
  );
}

function SpacesAndForm({ mine }: { readonly mine: MySpaces }) {
  const spacesId = useId();

  return (
    <div className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[minmax(0,1fr)]">
      {mine.canCreateIn.length > 0 ? (
        <NewSpaceForm sections={mine.canCreateIn} />
      ) : (
        <Tile tone="dark" label="Criar meu espaço" className="md:col-span-8 md:min-h-0">
          <BodyState
            role="status"
            icon={<DiaryIcon name="lock" />}
            title={
              mine.spaces.length > 0
                ? 'Você já tem um espaço em cada seção em que pode criar.'
                : 'Sua conta ainda não pode criar um espaço em Parceiros.'
            }
            hint={mine.spaces.length > 0 ? undefined : 'Os espaços são de quem tem a função de Parceiro OG Lab, Empreendedor ou Criador de conteúdo.'}
          />
        </Tile>
      )}
      <Tile tone="deep-green" labelledBy={spacesId} className="md:col-span-4 md:min-h-0">
        <h2 id={spacesId} className="text-card-title font-bold">
          Meus espaços
        </h2>
        {mine.spaces.length === 0 ? (
          <p className="text-sm">Você ainda não tem um espaço.</p>
        ) : (
          <ul className="flex min-h-0 flex-col gap-2 md:scroll-inside">
            {mine.spaces.map((space) => (
              <li key={space.id}>
                <Link
                  to={parceirosPaths.mySpace(space.id)}
                  className="flex min-h-16 flex-col justify-center gap-1 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-2.5 -outline-offset-2 hover:bg-plant-black/44"
                >
                  <span className="font-semibold wrap-anywhere">{space.draft.name}</span>
                  <span className="text-[0.8125rem] text-off-white/85">{space.section.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Tile>
    </div>
  );
}

type Field = 'name' | 'headline' | 'description';

function NewSpaceForm({ sections }: { readonly sections: readonly PartnerSection[] }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const titleId = useId();
  const fieldAlert = useFieldAlert();
  const nameRef = useRef<HTMLInputElement>(null);
  const headlineRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [errors, setErrors] = useState<Readonly<Partial<Record<Field, string | undefined>>>>({});

  const create = useMutation({
    mutationFn: ({ section, name, headline, description }: { readonly section: PartnerSectionId } & Readonly<Record<Field, string>>) =>
      partnerOwnerApi.create(section, {
        name,
        headline,
        description,
        location: '',
        delivery: '',
        tags: [],
        links: [],
        coupons: [],
        products: [],
      }),
    onSuccess: async (created) => {
      storeOwnSpace(queryClient, created);
      await navigate(parceirosPaths.mySpace(created.id));
      showToast('Espaço criado. Complete o que quiser e envie para revisão.');
    },
    onError: (error) => {
      if (isPartnerRefusal(error, 'spaceExists')) {
        void refreshMySpaces(queryClient);
      }
    },
  });

  const onSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (create.isPending) {
      return;
    }

    const data = new FormData(event.currentTarget);
    const text = (key: string) => {
      const value = data.get(key);
      return typeof value === 'string' ? value : '';
    };
    const section = sections.find((item) => item.id === text('section')) ?? sections[0];
    const values = { name: text('name'), headline: text('headline'), description: text('description') };
    const found = {
      name: partnerTextError('name', values.name),
      headline: partnerTextError('headline', values.headline),
      description: partnerTextError('description', values.description),
    };

    create.reset();
    flushSync(() => {
      setErrors(found);
      fieldAlert.clear();
    });
    const invalid = reportFirstInvalid(
      [
        { input: nameRef.current, error: found.name },
        { input: headlineRef.current, error: found.headline },
        { input: descriptionRef.current, error: found.description },
      ],
      fieldAlert.announceLater,
    );

    if (!invalid && section !== undefined) {
      const clean = (value: string) => value.replaceAll('\r\n', '\n').normalize('NFC').trim();
      create.mutate({
        section: section.id,
        name: clean(values.name),
        headline: clean(values.headline),
        description: clean(values.description),
      });
    }
  };

  return (
    <Tile tone="gold" labelledBy={titleId} className="md:col-span-8 md:min-h-0 md:scroll-inside">
      <form noValidate onSubmit={onSubmit} className="flex flex-col gap-2.5">
        <h2 id={titleId} className="text-card-title font-bold">
          Criar meu espaço
        </h2>
        <p className="text-sm">
          O espaço começa como rascunho: só os membros veem depois que a moderação aprovar. Cupons, links e a vitrine você completa
          em seguida.
        </p>
        <p role="alert" className="sr-only">
          {fieldAlert.text}
        </p>
        <fieldset className="flex min-w-0 flex-col">
          <legend className="mb-1 font-semibold">Seção</legend>
          {sections.map((section, index) => (
            <label key={section.id} className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="radio"
                name="section"
                value={section.id}
                defaultChecked={index === 0}
                className="size-5 shrink-0 cursor-pointer accent-tile-dark"
              />
              <span className="py-2">
                {section.name} <span className="text-sm">({sectionRoles[section.id]})</span>
              </span>
            </label>
          ))}
        </fieldset>
        <TextField ref={nameRef} label="Nome" name="name" error={errors.name} errorMessages={textMessages('name')} />
        <TextField
          ref={headlineRef}
          label="Chamada"
          name="headline"
          hint="A linha sob o nome nas listas."
          error={errors.headline}
          errorMessages={textMessages('headline')}
        />
        <TextAreaField
          ref={descriptionRef}
          label="Descrição"
          name="description"
          maxLength={partnerLimits.description.max}
          error={errors.description}
          errorMessages={textMessages('description')}
          sizeClassName="min-h-24"
        />
        <RequestAlert error={create.isError ? partnerFailureMessage(create.error) : undefined} errorMessages={failureMessages} />
        <Button type="submit" className="self-start">
          {create.isPending ? 'Criando…' : 'Criar espaço'}
        </Button>
      </form>
    </Tile>
  );
}
