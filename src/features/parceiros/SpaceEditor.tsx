import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { ConfirmDialog, RequestAlert } from '../../components/ConfirmDialog';
import { showErrorToast } from '../../components/errorToast';
import { IconButton } from '../../components/IconButton';
import { PageTitle } from '../../components/PageTitle';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { Tile, type TileTone } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { type CheckedField, reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { DiaryIcon } from '../diarios/diaryIcons';
import { partnerOwnerApi, refreshMySpaces, storeOwnSpace } from './api/partnerOwnerApi';
import {
  type CouponInput,
  type OwnSpace,
  type PartnerContent,
  type PartnerContentInput,
  type PartnerSection,
  type PartnerSectionId,
  type ProductInput,
  bestCouponOf,
  contentInput,
  isPartnerRefusal,
  linkUrlError,
  linkUrlMessage,
  partnerFailureMessage,
  partnerFailureTexts,
  partnerLimits,
  partnerTextError,
} from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { missingNeedsToast, sectionProfiles, sendingNeeds } from './sectionProfiles';
import { PhotoPlaceholder, SpaceAvatar } from './spaceParts';
import { couponLine, isExpired, todayInSaoPaulo } from './spaceText';
import { CouponDialog, ProductDialog } from './SpaceItemDialogs';
import { splitTags, tagMessages, tagsError, textMessages } from './spaceFields';
import { FieldNeedMark } from '../../components/FieldNeed';

/** Said when «Enviar para revisão» is pressed while the list of what a sending needs is not done. */
export const needsMessage = 'Complete o que falta, na lista «Para enviar», e envie de novo.';

const failureMessages: readonly string[] = [...Object.values(partnerFailureTexts), needsMessage];

interface LinkRow {
  readonly key: string;
  readonly label: string;
  readonly url: string;
}

/** The draft as the screen edits it: the texts as typed, the tags as one line. */
interface EditorDraft {
  readonly name: string;
  readonly headline: string;
  readonly description: string;
  readonly location: string;
  readonly delivery: string;
  readonly tags: string;
  readonly links: readonly LinkRow[];
  readonly coupons: readonly CouponInput[];
  readonly products: readonly ProductInput[];
}

let nextKey = 0;
const newKey = () => {
  nextKey += 1;
  return `novo-${String(nextKey)}`;
};

const emptyDraft: EditorDraft = {
  name: '',
  headline: '',
  description: '',
  location: '',
  delivery: '',
  tags: '',
  links: [],
  coupons: [],
  products: [],
};

function draftOf(content: PartnerContent): EditorDraft {
  const input = contentInput(content);

  return {
    ...input,
    tags: input.tags.join(', '),
    links: input.links.map((link) => ({ key: newKey(), ...link })),
  };
}

const clean = (value: string) => value.normalize('NFC').trim();

function inputOf(draft: EditorDraft): PartnerContentInput {
  return {
    name: clean(draft.name),
    headline: clean(draft.headline),
    description: clean(draft.description.replaceAll('\r\n', '\n')),
    location: clean(draft.location),
    delivery: clean(draft.delivery),
    tags: splitTags(draft.tags),
    links: draft.links.map((link) => ({ label: clean(link.label), url: link.url.trim() })),
    coupons: draft.coupons,
    products: draft.products,
  };
}

const sameInput = (a: PartnerContentInput, b: PartnerContentInput) => JSON.stringify(a) === JSON.stringify(b);

type ProfileField = 'name' | 'headline' | 'description' | 'location' | 'delivery';
type Errors = Readonly<Record<string, string | undefined>>;

const profileFields: readonly ProfileField[] = ['name', 'headline', 'description', 'location', 'delivery'];

/** Each field's error, links by `label-<key>` and `url-<key>`. */
function errorsOf(draft: EditorDraft): Errors {
  const errors: Record<string, string | undefined> = {};

  for (const field of profileFields) {
    errors[field] = partnerTextError(field, draft[field]);
  }
  errors['tags'] = tagsError(draft.tags);
  for (const link of draft.links) {
    errors[`label-${link.key}`] = partnerTextError('linkLabel', link.label);
    errors[`url-${link.key}`] = linkUrlError(link.url);
  }
  return errors;
}

type ItemDialog =
  | { readonly kind: 'coupon'; readonly index: number | null }
  | { readonly kind: 'product'; readonly index: number | null }
  | { readonly kind: 'discard' }
  | null;

/** The header's tile, as the section's card on the entrance. */
const sectionTones: Readonly<Record<PartnerSectionId, TileTone>> = {
  oficiais: 'gold',
  empreendedores: 'dark',
  criadores: 'green',
};

/** The review state as a short line beside the title. */
function stateLine(space: OwnSpace | null, dirty: boolean): string {
  if (space === null) {
    return 'Novo espaço, ainda não salvo';
  }
  if (dirty) {
    return 'Alterações não salvas';
  }
  switch (space.reviewState) {
    case 'pending':
      return 'Aguardando revisão';
    case 'refused':
      return 'Recusado pela moderação';
    case 'editing':
      return space.published === null ? 'Rascunho, ainda não publicado' : 'Publicado · rascunho com alterações não enviadas';
    default:
      return 'Publicado';
  }
}

/** The tags typed, with a suggestion added or taken out, as the field's one line. */
function toggledTags(tags: string, tag: string): string {
  const current = splitTags(tags);
  const has = current.some((item) => item.toLocaleLowerCase('pt-BR') === tag.toLocaleLowerCase('pt-BR'));

  return (has ? current.filter((item) => item.toLocaleLowerCase('pt-BR') !== tag.toLocaleLowerCase('pt-BR')) : [...current, tag]).join(', ');
}

/**
 * «Meu espaço» and «Criar meu espaço» (canvas `ParceiroE2`, `PerfilCriador`, `PerfilEmpreendedor`,
 * `PerfilParceiro`): the section's own form, its words from `sectionProfiles`, with a preview of
 * the space in the members' list and what a sending still needs. With `space` `null` nothing
 * exists yet: «Salvar rascunho» creates the space, «Enviar para revisão» creates and sends it,
 * and the editor of the new space opens. Otherwise «Salvar» keeps the draft (and takes a sending
 * out of the queue), «Enviar para revisão» saves what changed and sends it, «Descartar» goes back
 * to the published version. Every write sends the `updatedAt` read last; a stale answer reads the
 * space again, which replaces the draft on screen, and says so. On a phone, the new space's form
 * goes one part at a time.
 */
export function SpaceEditor({ space, section }: { readonly space: OwnSpace | null; readonly section: PartnerSection }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const titleId = useId();
  const linksId = useId();
  const couponsId = useId();
  const showcaseId = useId();
  const previewId = useId();
  const needsId = useId();
  const fieldAlert = useFieldAlert();
  const profile = sectionProfiles[section.id];
  const tone = sectionTones[section.id];
  const onGold = tone === 'gold';
  const [base, setBase] = useState(space?.updatedAt ?? null);
  const [draft, setDraft] = useState(() => (space === null ? emptyDraft : draftOf(space.draft)));
  const [errors, setErrors] = useState<Errors>({});
  const [dialog, setDialog] = useState<ItemDialog>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [step, setStep] = useState(0);
  const formRef = useRef<HTMLDivElement>(null);
  const today = todayInSaoPaulo();

  // A new reading of the space (a save, a discard, a stale re-read) replaces what is on screen.
  if (space !== null && space.updatedAt !== base) {
    setBase(space.updatedAt);
    setDraft(draftOf(space.draft));
    setErrors({});
  }

  const input = inputOf(draft);
  const dirty = space === null || !sameInput(input, contentInput(space.draft));
  const needs = sendingNeeds(section.id, input);
  const { showsCoupons, showsProducts } = profile;
  const showsPlace = profile.showsPlace || draft.location !== '' || draft.delivery !== '';
  /** A field by its name, for focus: only read in event handlers. */
  const fieldNamed = (name: string) =>
    formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`) ?? null;

  const fail = (error: Error) => {
    if (isPartnerRefusal(error, 'stale') || isPartnerRefusal(error, 'notFound') || isPartnerRefusal(error, 'spaceExists')) {
      void refreshMySpaces(queryClient);
    }
    setFailure(partnerFailureMessage(error));
  };

  const save = useMutation({
    mutationFn: () => (space === null ? partnerOwnerApi.create(section.id, input) : partnerOwnerApi.save(space, input)),
    onSuccess: async (updated) => {
      storeOwnSpace(queryClient, updated);
      if (space === null) {
        await navigate(parceirosPaths.mySpace(updated.id), { replace: true });
        void refreshMySpaces(queryClient);
        showToast('Rascunho salvo. Envie para revisão quando estiver pronto.');
        return;
      }
      showToast(
        space.reviewState === 'pending'
          ? 'Rascunho salvo. Ele saiu da fila de revisão: envie de novo quando estiver pronto.'
          : 'Rascunho salvo. Envie para revisão quando estiver pronto.',
      );
    },
    onError: fail,
  });

  const submit = useMutation({
    mutationFn: async () => {
      const saved = space === null ? await partnerOwnerApi.create(section.id, input) : dirty ? await partnerOwnerApi.save(space, input) : space;

      if (space === null) {
        storeOwnSpace(queryClient, saved);
      }
      return partnerOwnerApi.submit(saved);
    },
    onSuccess: async (updated) => {
      storeOwnSpace(queryClient, updated);
      if (space === null) {
        await navigate(parceirosPaths.mySpace(updated.id), { replace: true });
        void refreshMySpaces(queryClient);
      }
      showToast(
        updated.published === null
          ? 'Enviado para revisão. O espaço aparece para os membros quando a moderação aprovar.'
          : 'Enviado para revisão. A versão publicada segue no ar até a moderação aprovar.',
      );
    },
    onError: fail,
  });

  const discard = useMutation({
    mutationFn: (id: string) => partnerOwnerApi.discard(id),
    onSuccess: async () => {
      setDialog(null);
      if (space?.published === null) {
        await navigate(parceirosPaths.home, { replace: true });
        showToast('Espaço apagado.');
      } else {
        showToast('Rascunho descartado. O espaço voltou à versão publicada.');
      }
      void refreshMySpaces(queryClient);
    },
  });

  const busy = save.isPending || submit.isPending;

  /** Checks every field; with an error, sends focus to the first. */
  const checked = (): boolean => {
    const found = errorsOf(draft);

    flushSync(() => {
      setErrors(found);
      setFailure(undefined);
      fieldAlert.clear();
    });

    const fields: CheckedField[] = Object.entries(found).map(([key, error]) => ({ input: fieldNamed(key), error }));

    return !reportFirstInvalid(fields, fieldAlert.announceLater);
  };

  const update = (change: Partial<EditorDraft>) => {
    setDraft((current) => ({ ...current, ...change }));
  };

  const setLink = (key: string, change: Partial<LinkRow>) => {
    update({ links: draft.links.map((link) => (link.key === key ? { ...link, ...change } : link)) });
  };

  const addLink = (label: string) => {
    const key = newKey();

    flushSync(() => {
      update({ links: [...draft.links, { key, label, url: '' }] });
    });
    fieldNamed(label === '' ? `label-${key}` : `url-${key}`)?.focus();
  };

  const moveProduct = (index: number, by: -1 | 1) => {
    const products = [...draft.products];
    const [moved] = products.splice(index, 1);

    if (moved !== undefined) {
      products.splice(index + by, 0, moved);
      update({ products });
    }
  };

  // On a phone the new space's form goes one part at a time; a part not on screen is only hidden.
  const steps = ['Sobre', profile.linksTitle, ...(showsCoupons ? ['Cupom'] : []), ...(showsProducts ? [profile.productsTitle] : [])];
  const stepped = space === null;
  const lastStep = steps.length - 1;
  const partClass = (part: string) => (stepped && steps[step] !== part ? 'max-md:hidden' : '');
  const usedLabels = new Set(draft.links.map((link) => clean(link.label).toLocaleLowerCase('pt-BR')));
  const presets = profile.linkPresets.filter((label) => !usedLabels.has(label.toLocaleLowerCase('pt-BR')));
  const chosenTags = new Set(splitTags(draft.tags).map((tag) => tag.toLocaleLowerCase('pt-BR')));
  const best = bestCouponOf(
    draft.coupons.map((coupon) => ({ ...coupon, id: coupon.id ?? '' })),
    today,
  );
  const previewName = input.name === '' ? 'Seu nome aqui' : input.name;
  const discardable = space !== null && (dirty || space.reviewState !== 'approved');
  const couponDialog = dialog?.kind === 'coupon' ? dialog : null;
  const productDialog = dialog?.kind === 'product' ? dialog : null;
  const editedCoupon = couponDialog?.index === null || couponDialog === null ? null : (draft.coupons[couponDialog.index] ?? null);
  const editedProduct = productDialog?.index === null || productDialog === null ? null : (draft.products[productDialog.index] ?? null);
  const placeIn = <T,>(list: readonly T[], index: number | null, item: T) =>
    index === null ? [...list, item] : list.map((current, position) => (position === index ? item : current));
  const without = <T,>(list: readonly T[], index: number | null) => list.filter((_item, position) => position !== index);
  // Hints and quiet texts read on the gold tile in its own dark ink.
  const quiet = onGold ? 'text-tile-dark/85' : 'text-green-gray';
  const goldHints = onGold ? '[&_p.text-green-gray]:text-tile-dark/85' : '';
  const tileButton = onGold ? 'on-gold' : 'secondary';

  const sendNow = () => {
    if (busy || !checked()) {
      return;
    }
    const missing = needs.filter((need) => !need.done);
    if (missing.length > 0) {
      setFailure(needsMessage);
      showErrorToast(missingNeedsToast(missing));
      document.getElementById(needsId)?.focus();
      return;
    }
    submit.mutate();
  };

  return (
    <div
      ref={formRef}
      className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[auto_auto_minmax(0,1fr)_fit-content(40%)]"
    >
      <div className="flex min-w-0 flex-col gap-2 px-1.5 md:col-span-7 md:row-start-1">
        <div className="flex min-w-0 flex-col gap-2 md:flex-row md:flex-wrap md:items-center md:gap-3">
          <PageTitle className="text-section font-bold wrap-break-word" focusPath={space?.id ?? section.id}>
            {space === null ? profile.heading : `Editando: ${profile.heading.replace('Seu espaço', 'espaço')}`}
          </PageTitle>
          <p className="inline-flex min-h-8 items-center gap-2 self-start rounded-2xl border border-transparent bg-og-gold/18 px-3 text-sm font-semibold text-og-gold md:self-auto">
            <span aria-hidden="true" className="size-2 flex-none rounded-full bg-og-gold forced-colors:bg-[CanvasText]" />
            {stateLine(space, space === null ? false : dirty)}
          </p>
          {space !== null && space.published !== null && !space.paused && (
            <Link
              to={parceirosPaths.partner(space.id)}
              className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-success-green underline-offset-4 hover:underline md:self-auto"
            >
              Ver meu espaço publicado
            </Link>
          )}
        </div>
        {space === null && <p className="text-sm text-off-white/85">{profile.intro}</p>}
      </div>
      <div className="flex flex-col gap-2 md:col-span-7 md:row-start-2">
        {space?.reviewState === 'refused' && (
          <p className="rounded-[1.375rem] border border-transparent bg-alert-surface px-4.5 py-3 text-sm wrap-anywhere">
            <strong>A moderação recusou a última revisão.</strong> Motivo: {space.refusalReason}
          </p>
        )}
        {space?.paused === true && (
          <p className="rounded-[1.375rem] border border-transparent bg-alert-surface px-4.5 py-3 text-sm wrap-anywhere">
            <strong>Espaço pausado pela moderação.</strong> Os membros não o veem até ele ser reativado. Motivo: {space.pauseReason}
          </p>
        )}
        <div
          id={needsId}
          tabIndex={-1}
          className="flex flex-col gap-2 rounded-[1.375rem] border border-transparent bg-forest-green px-4.5 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4"
        >
          <span className="text-sm font-bold">Para enviar:</span>
          <ul aria-label="O que um envio precisa" className="flex flex-wrap gap-x-4 gap-y-1">
            {needs.map((need) => (
              <li key={need.label} className={`inline-flex items-center gap-1.5 text-sm ${need.done ? '' : 'font-semibold text-og-gold'}`}>
                <DiaryIcon name={need.done ? 'check' : 'alert'} />
                {need.label}
                <span className="sr-only">{need.done ? ': pronto' : ': falta'}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      <Tile
        tone={tone}
        labelledBy={titleId}
        className={`md:col-span-8 md:row-start-3 md:min-h-0 md:scroll-inside md:flex-row md:items-start md:gap-4.5 ${goldHints} ${stepped && steps[step] !== 'Sobre' && steps[step] !== profile.linksTitle ? 'max-md:hidden' : ''}`}
      >
        <div className={`flex flex-none flex-col items-center gap-2 ${stepped ? 'max-md:hidden' : ''}`}>
          <SpaceAvatar name={previewName} size="lg" />
          <p className={`max-w-28 text-center text-xs ${quiet}`}>A imagem chega numa próxima versão.</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <h2 id={titleId} className={`text-card-title font-bold ${partClass('Sobre')}`}>
            {section.id === 'criadores' ? 'Quem é você' : 'Sua marca'}
          </h2>
          <div className={`grid min-w-0 gap-x-3 gap-y-1 md:grid-cols-2 ${partClass('Sobre')}`}>
            <TextField need="required"
              label={profile.nameLabel}
              name="name"
              hint={profile.nameHint === '' ? undefined : profile.nameHint}
              value={draft.name}
              onChange={(event) => {
                update({ name: event.currentTarget.value });
              }}
              error={errors['name']}
              errorMessages={textMessages('name')}
            />
            <TextField need="required"
              label={profile.headlineLabel}
              name="headline"
              hint={profile.headlineHint}
              value={draft.headline}
              onChange={(event) => {
                update({ headline: event.currentTarget.value });
              }}
              error={errors['headline']}
              errorMessages={textMessages('headline')}
            />
            <div className="md:col-span-2">
              <TextAreaField need="required"
                key={base ?? 'novo'}
                label={profile.descriptionLabel}
                name="description"
                maxLength={partnerLimits.description.max}
                defaultValue={draft.description}
                onInput={(event) => {
                  update({ description: event.currentTarget.value });
                }}
                error={errors['description']}
                errorMessages={textMessages('description')}
                sizeClassName="min-h-24"
              />
            </div>
            {showsPlace && (
              <>
                <TextField need="optional"
                  label="Cidade"
                  name="location"
                  placeholder="Porto Alegre, RS"
                  value={draft.location}
                  onChange={(event) => {
                    update({ location: event.currentTarget.value });
                  }}
                  error={errors['location']}
                  errorMessages={textMessages('location')}
                />
                <TextField need="optional"
                  label="Entrega"
                  name="delivery"
                  placeholder="Todo o Brasil"
                  value={draft.delivery}
                  onChange={(event) => {
                    update({ delivery: event.currentTarget.value });
                  }}
                  error={errors['delivery']}
                  errorMessages={textMessages('delivery')}
                />
              </>
            )}
            <div className="flex flex-col gap-2 md:col-span-2">
              <TextField need="optional"
                label={profile.tagsLabel}
                name="tags"
                hint={`Até ${String(partnerLimits.tags)}, separados por vírgula. Toque numa sugestão para pôr ou tirar.`}
                value={draft.tags}
                onChange={(event) => {
                  update({ tags: event.currentTarget.value });
                }}
                error={errors['tags']}
                errorMessages={tagMessages}
              />
              <div role="group" aria-label="Sugestões" className="flex flex-wrap gap-1.5">
                {profile.tagSuggestions.map((tag) => {
                  const on = chosenTags.has(tag.toLocaleLowerCase('pt-BR'));

                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      className={`inline-flex min-h-11 items-center rounded-[1.375rem] border border-transparent px-4 text-sm font-semibold ${on ? 'bg-off-white text-tile-dark' : 'bg-plant-black/32 text-off-white hover:bg-plant-black/48'}`}
                      onClick={() => {
                        update({ tags: toggledTags(draft.tags, tag) });
                      }}
                    >
                      {tag}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
          <fieldset aria-labelledby={linksId} className={`flex min-w-0 flex-col gap-2 ${partClass(profile.linksTitle)}`}>
            <h2 id={linksId} className="text-card-title font-bold">
              {profile.linksTitle} <FieldNeedMark need={section.id === 'oficiais' ? 'optional' : 'required'} />
            </h2>
            {draft.links.map((link, index) => (
              <div key={link.key} className="flex min-w-0 flex-col gap-x-3 sm:flex-row sm:items-start">
                <TextField need="required"
                  label={`Nome do link ${String(index + 1)}`}
                  name={`label-${link.key}`}
                  placeholder="Site"
                  value={link.label}
                  onChange={(event) => {
                    setLink(link.key, { label: event.currentTarget.value });
                  }}
                  error={errors[`label-${link.key}`]}
                  errorMessages={textMessages('linkLabel')}
                  className="sm:w-40 sm:flex-none"
                />
                <TextField need="required"
                  label={`Endereço do link ${String(index + 1)}`}
                  name={`url-${link.key}`}
                  type="url"
                  placeholder="https://"
                  value={link.url}
                  onChange={(event) => {
                    setLink(link.key, { url: event.currentTarget.value });
                  }}
                  error={errors[`url-${link.key}`]}
                  errorMessages={[linkUrlMessage]}
                  className="min-w-0 flex-1"
                />
                <IconButton
                  label={`Remover o link ${String(index + 1)}`}
                  icon={<DiaryIcon name="trash" />}
                  className="sm:mt-8"
                  onClick={() => {
                    update({ links: draft.links.filter((item) => item.key !== link.key) });
                  }}
                />
              </div>
            ))}
            {draft.links.length < partnerLimits.links ? (
              <div role="group" aria-label="Adicionar link" className="flex flex-wrap gap-1.5">
                {presets.map((label) => (
                  <Button
                    key={label}
                    variant={tileButton}
                    className="gap-2"
                    onClick={() => {
                      addLink(label);
                    }}
                  >
                    <DiaryIcon name="plus" />
                    {label}
                  </Button>
                ))}
                <Button
                  variant={tileButton}
                  className="gap-2"
                  onClick={() => {
                    addLink('');
                  }}
                >
                  <DiaryIcon name="plus" />
                  Outro link
                </Button>
              </div>
            ) : (
              <p className="text-sm">Limite de {partnerLimits.links} links.</p>
            )}
          </fieldset>
        </div>
      </Tile>
      <Tile tone="dark" labelledBy={previewId} className={`md:col-span-4 md:row-start-3 md:min-h-0 md:scroll-inside ${stepped && step !== lastStep ? 'max-md:hidden' : ''}`}>
        <h2 id={previewId} className="text-card-title font-bold">
          Como os membros vão ver
        </h2>
        <p className="text-sm text-green-gray">Na lista «{section.name}»</p>
        <div className="flex min-w-0 items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-3 py-2.5">
          <SpaceAvatar name={previewName} />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-semibold wrap-anywhere">{previewName}</span>
            <span className="text-[0.8125rem] wrap-anywhere text-off-white/85">{input.headline === '' ? profile.headlineHint : input.headline}</span>
          </span>
          {best !== null && (
            <span className="flex-none text-[0.8125rem] font-bold text-og-gold">
              {best.percent}% · {best.code}
            </span>
          )}
        </div>
        {(input.links.length > 0 || input.tags.length > 0) && (
          <>
            <p className="text-sm text-green-gray">Na sua página</p>
            <ul aria-label="Etiquetas e links" className="flex flex-wrap gap-1.5">
              {input.tags.map((tag) => (
                <li key={`tag-${tag}`} className="rounded-2xl border border-transparent bg-off-white/12 px-3 py-1 text-[0.8125rem]">
                  {tag}
                </li>
              ))}
              {input.links.map((link, index) => (
                <li
                  key={`link-${String(index)}`}
                  className="rounded-2xl border border-transparent bg-off-white px-3 py-1 text-[0.8125rem] font-semibold text-tile-dark"
                >
                  {link.label === '' ? 'Link' : link.label}
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-auto text-[0.8125rem] text-green-gray">A prévia muda enquanto você escreve.</p>
      </Tile>
      {showsCoupons && (
        <Tile tone="dark" labelledBy={couponsId} className={`md:col-span-4 md:row-start-4 md:min-h-0 ${partClass('Cupom')}`}>
          <div className="flex items-center gap-2">
            <h2 id={couponsId} className="mr-auto text-card-title font-bold">
              {section.id === 'oficiais' ? 'Cupom da comunidade' : 'Cupons'} <FieldNeedMark need="optional" />
            </h2>
            {draft.coupons.length < partnerLimits.coupons ? (
              <Button
                variant="secondary"
                className="gap-2"
                onClick={() => {
                  setDialog({ kind: 'coupon', index: null });
                }}
              >
                <DiaryIcon name="plus" />
                Novo cupom
              </Button>
            ) : (
              <p className="text-sm text-green-gray">Limite de {partnerLimits.coupons} cupons.</p>
            )}
          </div>
          {draft.coupons.length === 0 ? (
            <p className="text-sm text-green-gray">{profile.couponsHint}</p>
          ) : (
            <ul className="flex min-h-0 flex-col gap-2 md:scroll-inside">
              {draft.coupons.map((coupon, index) => (
                <li
                  key={coupon.id ?? `${coupon.code}-${String(index)}`}
                  className="flex items-center gap-3 rounded-[1.375rem] border border-transparent bg-plant-black/28 py-2 pr-2 pl-4"
                >
                  <span className="flex-none text-card-title font-bold text-og-gold">{coupon.percent}%</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <code className="font-semibold wrap-anywhere">{coupon.code}</code>
                    <span className="text-[0.8125rem] wrap-anywhere text-green-gray">
                      {couponLine({ ...coupon, id: coupon.id ?? '' }, today)}
                    </span>
                    {isExpired({ ...coupon, id: coupon.id ?? '' }, today) && (
                      <span className="text-[0.8125rem] font-semibold text-og-gold">Vencido: não aparece para os membros.</span>
                    )}
                  </span>
                  <IconButton
                    label={`Editar cupom ${coupon.code}`}
                    icon={<DiaryIcon name="pen" />}
                    onClick={() => {
                      setDialog({ kind: 'coupon', index });
                    }}
                  />
                </li>
              ))}
            </ul>
          )}
        </Tile>
      )}
      {showsProducts && (
        <Tile
          tone="deep-green"
          labelledBy={showcaseId}
          className={`md:row-start-4 md:min-h-0 ${showsCoupons ? 'md:col-span-8' : 'md:col-span-12'} ${partClass(profile.productsTitle)}`}
        >
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={showcaseId} className="text-card-title font-bold">
              {profile.productsTitle} <FieldNeedMark need="optional" />
            </h2>
            <span className="mr-auto text-[0.8125rem] text-green-gray">
              {draft.products.length === 1 ? `1 ${profile.productNoun}` : `${String(draft.products.length)} ${profile.productsNoun}`}
              {section.id === 'criadores' ? '' : ' · sem preço'}
            </span>
            {draft.products.length < partnerLimits.products ? (
              <Button
                variant="secondary"
                className="gap-2"
                onClick={() => {
                  setDialog({ kind: 'product', index: null });
                }}
              >
                <DiaryIcon name="plus" />
                Adicionar {profile.productNoun}
              </Button>
            ) : (
              <p className="text-sm text-green-gray">
                Limite de {partnerLimits.products} {profile.productsNoun}.
              </p>
            )}
          </div>
          {draft.products.length === 0 ? (
            <p className="text-sm text-green-gray">{profile.productsEmpty}</p>
          ) : (
            <ol
              aria-label={`${profile.productsTitle}, na ordem da página`}
              className="grid min-h-0 grid-cols-1 gap-2 sm:grid-cols-2 md:scroll-inside lg:grid-cols-3"
            >
              {draft.products.map((product, index) => (
                <li
                  key={product.id ?? `${product.name}-${String(index)}`}
                  className="flex min-w-0 flex-col gap-2 rounded-[1.375rem] border border-transparent bg-plant-black/28 p-2.5"
                >
                  {section.id !== 'criadores' && <PhotoPlaceholder className="h-20 w-full" />}
                  <span className="font-semibold wrap-anywhere">{product.name}</span>
                  {product.description !== '' && <span className="text-[0.8125rem] wrap-anywhere text-off-white/85">{product.description}</span>}
                  {product.url !== null && <span className="text-[0.8125rem] wrap-anywhere text-green-gray">{product.url}</span>}
                  <span className="mt-auto flex justify-end gap-1">
                    {index > 0 && (
                      <IconButton
                        label={`Mover ${product.name} para antes`}
                        size="sm"
                        icon={<DiaryIcon name="back" />}
                        tooltip="above"
                        onClick={() => {
                          moveProduct(index, -1);
                        }}
                      />
                    )}
                    {index < draft.products.length - 1 && (
                      <IconButton
                        label={`Mover ${product.name} para depois`}
                        size="sm"
                        icon={<DiaryIcon name="move" />}
                        tooltip="above"
                        onClick={() => {
                          moveProduct(index, 1);
                        }}
                      />
                    )}
                    <IconButton
                      label={`Editar ${product.name}`}
                      size="sm"
                      icon={<DiaryIcon name="pen" />}
                      tooltip="above"
                      onClick={() => {
                        setDialog({ kind: 'product', index });
                      }}
                    />
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Tile>
      )}
      {stepped && (
        <nav aria-label="Partes do formulário" className="flex items-center gap-2 md:hidden">
          <p className="mr-auto text-sm text-off-white/85">
            Parte {step + 1} de {steps.length}: {steps[step]}
          </p>
          {step > 0 && (
            <Button
              variant="secondary"
              onClick={() => {
                setStep(step - 1);
              }}
            >
              Voltar
            </Button>
          )}
          {step < lastStep && (
            <Button
              onClick={() => {
                setStep(step + 1);
              }}
            >
              Continuar
            </Button>
          )}
        </nav>
      )}
      <div
        className={`flex flex-col gap-2 md:col-span-5 md:col-start-8 md:row-span-2 md:row-start-1 md:items-end ${stepped && step !== lastStep ? 'max-md:hidden' : ''}`}
      >
        <div className="flex flex-wrap gap-2 md:justify-end">
          {space !== null && discardable && (
            <Button
              variant="danger"
              onClick={() => {
                setDialog({ kind: 'discard' });
              }}
            >
              {space.published === null ? 'Apagar espaço' : 'Descartar'}
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => {
              if (!busy && checked()) {
                save.mutate();
              }
            }}
          >
            {save.isPending ? 'Salvando…' : space === null ? 'Salvar rascunho' : 'Salvar'}
          </Button>
          <Button onClick={sendNow}>{submit.isPending ? 'Enviando…' : 'Enviar para revisão'}</Button>
        </div>
        <RequestAlert error={failure} errorMessages={failureMessages} quietMessages={[needsMessage]} className="w-full md:max-w-md" />
      </div>
      {couponDialog !== null && (
        <CouponDialog
          coupon={editedCoupon}
          otherCodes={draft.coupons.filter((_coupon, index) => index !== couponDialog.index).map((coupon) => coupon.code)}
          onDone={(coupon) => {
            update({ coupons: placeIn(draft.coupons, couponDialog.index, coupon) });
            setDialog(null);
          }}
          onRemove={() => {
            update({ coupons: without(draft.coupons, couponDialog.index) });
            setDialog(null);
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {productDialog !== null && (
        <ProductDialog
          product={editedProduct}
          profile={profile}
          onDone={(product) => {
            update({ products: placeIn(draft.products, productDialog.index, product) });
            setDialog(null);
          }}
          onRemove={() => {
            update({ products: without(draft.products, productDialog.index) });
            setDialog(null);
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog?.kind === 'discard' && space !== null && (
        <ConfirmDialog
          title={space.published === null ? 'Apagar este espaço?' : 'Descartar o rascunho?'}
          message={
            space.published === null
              ? 'O espaço nunca foi publicado, então descartar o rascunho apaga o espaço. Não dá para desfazer.'
              : 'O rascunho volta a ser a versão publicada, e o que estiver aguardando revisão sai da fila. Não dá para desfazer.'
          }
          confirmLabel={space.published === null ? 'Apagar espaço' : 'Descartar'}
          pendingLabel="Descartando…"
          tone="danger"
          pending={discard.isPending}
          error={discard.isError ? partnerFailureMessage(discard.error) : undefined}
          errorMessages={failureMessages}
          onConfirm={() => {
            if (space.reviewState === 'approved') {
              // Nothing is saved apart from what is published: only the screen's changes go.
              setDraft(draftOf(space.draft));
              setErrors({});
              setDialog(null);
              showToast('Alterações descartadas.');
            } else {
              discard.mutate(space.id);
            }
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}

