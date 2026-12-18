import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link, useNavigate } from 'react-router';

import { Button } from '../../components/Button';
import { ConfirmDialog, RequestAlert } from '../../components/ConfirmDialog';
import { IconButton } from '../../components/IconButton';
import { PageTitle } from '../../components/PageTitle';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { Tile } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { type CheckedField, reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { DiaryIcon } from '../diarios/diaryIcons';
import { partnerOwnerApi, refreshMySpaces, storeOwnSpace } from './api/partnerOwnerApi';
import {
  type CouponInput,
  type OwnSpace,
  type PartnerContent,
  type PartnerContentInput,
  type ProductInput,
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
import { PhotoPlaceholder, SpaceAvatar } from './spaceParts';
import { couponLine, isExpired, todayInSaoPaulo } from './spaceText';
import { CouponDialog, ProductDialog } from './SpaceItemDialogs';
import { splitTags, tagMessages, tagsError, textMessages } from './spaceFields';

const failureMessages: readonly string[] = Object.values(partnerFailureTexts);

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

/** The review state as a short line beside the title. */
function stateLine(space: OwnSpace, dirty: boolean): string {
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

/**
 * «Meu espaço» (canvas `ParceiroE2`, `ParceiroE2Celular`): the owner's page edited in place.
 * «Cabeçalho» with the placeholder image, the profile and the links; «Cupons»; «Vitrine» with
 * each product's placeholder photo, name and description. «Salvar» keeps the draft (and takes a
 * sending out of the queue), «Enviar para revisão» saves what changed and sends it, «Descartar»
 * goes back to the published version. Every write sends the `updatedAt` read last; a stale answer
 * reads the space again, which replaces the draft on screen, and says so.
 */
export function SpaceEditor({ space }: { readonly space: OwnSpace }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const titleId = useId();
  const couponsId = useId();
  const showcaseId = useId();
  const fieldAlert = useFieldAlert();
  const [base, setBase] = useState(space.updatedAt);
  const [draft, setDraft] = useState(() => draftOf(space.draft));
  const [errors, setErrors] = useState<Errors>({});
  const [dialog, setDialog] = useState<ItemDialog>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const formRef = useRef<HTMLDivElement>(null);
  const today = todayInSaoPaulo();

  // A new reading of the space (a save, a discard, a stale re-read) replaces what is on screen.
  if (space.updatedAt !== base) {
    setBase(space.updatedAt);
    setDraft(draftOf(space.draft));
    setErrors({});
  }

  const input = inputOf(draft);
  const dirty = !sameInput(input, contentInput(space.draft));
  /** A field by its name, for focus: only read in event handlers. */
  const fieldNamed = (name: string) =>
    formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${name}"]`) ?? null;

  const fail = (error: Error) => {
    if (isPartnerRefusal(error, 'stale') || isPartnerRefusal(error, 'notFound')) {
      void refreshMySpaces(queryClient);
    }
    setFailure(partnerFailureMessage(error));
  };

  const save = useMutation({
    mutationFn: () => partnerOwnerApi.save(space, input),
    onSuccess: (updated) => {
      storeOwnSpace(queryClient, updated);
      showToast(
        space.reviewState === 'pending'
          ? 'Rascunho salvo. Ele saiu da fila de revisão: envie de novo quando estiver pronto.'
          : 'Rascunho salvo. Envie para revisão quando estiver pronto.',
      );
    },
    onError: fail,
  });

  const submit = useMutation({
    mutationFn: async () => partnerOwnerApi.submit(dirty ? await partnerOwnerApi.save(space, input) : space),
    onSuccess: (updated) => {
      storeOwnSpace(queryClient, updated);
      showToast(
        updated.published === null
          ? 'Enviado para revisão. O espaço aparece para os membros quando a moderação aprovar.'
          : 'Enviado para revisão. A versão publicada segue no ar até a moderação aprovar.',
      );
    },
    onError: fail,
  });

  const discard = useMutation({
    mutationFn: () => partnerOwnerApi.discard(space.id),
    onSuccess: async () => {
      setDialog(null);
      if (space.published === null) {
        await navigate(parceirosPaths.newSpace, { replace: true });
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

  const moveProduct = (index: number, by: -1 | 1) => {
    const products = [...draft.products];
    const [moved] = products.splice(index, 1);

    if (moved !== undefined) {
      products.splice(index + by, 0, moved);
      update({ products });
    }
  };

  const discardable = dirty || space.reviewState !== 'approved';
  const couponDialog = dialog?.kind === 'coupon' ? dialog : null;
  const productDialog = dialog?.kind === 'product' ? dialog : null;
  const editedCoupon = couponDialog?.index === null || couponDialog === null ? null : (draft.coupons[couponDialog.index] ?? null);
  const editedProduct = productDialog?.index === null || productDialog === null ? null : (draft.products[productDialog.index] ?? null);
  const placeIn = <T,>(list: readonly T[], index: number | null, item: T) =>
    index === null ? [...list, item] : list.map((current, position) => (position === index ? item : current));
  const without = <T,>(list: readonly T[], index: number | null) => list.filter((_item, position) => position !== index);

  return (
    <div ref={formRef} className="mt-6 flex flex-col gap-2.5 md:mt-0 md:grid md:min-h-0 md:flex-1 md:grid-cols-12 md:grid-rows-[auto_auto_minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-2 px-1.5 md:col-span-7 md:row-start-1 md:flex-row md:flex-wrap md:items-center md:gap-3">
        <PageTitle className="text-section font-bold wrap-break-word" focusPath={space.id}>
          Editando meu espaço
        </PageTitle>
        <p className="inline-flex min-h-8 items-center gap-2 self-start rounded-2xl border border-transparent bg-og-gold/18 px-3 text-sm font-semibold text-og-gold md:self-auto">
          <span aria-hidden="true" className="size-2 flex-none rounded-full bg-og-gold forced-colors:bg-[CanvasText]" />
          {stateLine(space, dirty)}
        </p>
        {space.published !== null && !space.paused && (
          <Link
            to={parceirosPaths.partner(space.id)}
            className="inline-flex min-h-11 items-center self-start text-sm font-semibold text-success-green underline-offset-4 hover:underline md:self-auto"
          >
            Ver meu espaço publicado
          </Link>
        )}
      </div>
      {(space.reviewState === 'refused' || space.paused || failure !== undefined) && (
        <div className="flex flex-col gap-2 md:col-span-12 md:row-start-2">
          {space.reviewState === 'refused' && (
            <p className="rounded-[1.375rem] border border-transparent bg-alert-surface px-4.5 py-3 text-sm wrap-anywhere">
              <strong>A moderação recusou a última revisão.</strong> Motivo: {space.refusalReason}
            </p>
          )}
          {space.paused && (
            <p className="rounded-[1.375rem] border border-transparent bg-alert-surface px-4.5 py-3 text-sm wrap-anywhere">
              <strong>Espaço pausado pela moderação.</strong> Os membros não o veem até ele ser reativado. Motivo: {space.pauseReason}
            </p>
          )}
        </div>
      )}
      <p role="alert" className="sr-only">
        {fieldAlert.text}
      </p>
      <Tile tone="gold" labelledBy={titleId} className="md:col-span-12 md:row-start-3 md:min-h-0 md:scroll-inside md:flex-row md:items-start md:gap-4.5">
        <div className="flex flex-none flex-col items-center gap-2">
          <SpaceAvatar name={clean(draft.name) === '' ? space.draft.name : draft.name} size="lg" />
          <p className="max-w-28 text-center text-xs">A imagem chega numa próxima versão.</p>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <h2 id={titleId} className="sr-only">
            Cabeçalho
          </h2>
          <div className="grid min-w-0 gap-x-3 gap-y-1 md:grid-cols-3">
            <TextField
              label="Nome"
              name="name"
              value={draft.name}
              onChange={(event) => {
                update({ name: event.currentTarget.value });
              }}
              error={errors['name']}
              errorMessages={textMessages('name')}
            />
            <TextField
              label="Onde (opcional)"
              name="location"
              value={draft.location}
              onChange={(event) => {
                update({ location: event.currentTarget.value });
              }}
              error={errors['location']}
              errorMessages={textMessages('location')}
            />
            <TextField
              label="Entrega (opcional)"
              name="delivery"
              value={draft.delivery}
              onChange={(event) => {
                update({ delivery: event.currentTarget.value });
              }}
              error={errors['delivery']}
              errorMessages={textMessages('delivery')}
            />
            <div className="md:col-span-2">
              <TextField
                label="Chamada"
                name="headline"
                hint="A linha sob o nome nas listas."
                value={draft.headline}
                onChange={(event) => {
                  update({ headline: event.currentTarget.value });
                }}
                error={errors['headline']}
                errorMessages={textMessages('headline')}
              />
            </div>
            <TextField
              label="Etiquetas (opcional)"
              name="tags"
              hint="Até 5, separadas por vírgula."
              value={draft.tags}
              onChange={(event) => {
                update({ tags: event.currentTarget.value });
              }}
              error={errors['tags']}
              errorMessages={tagMessages}
            />
            <div className="md:col-span-3">
              <TextAreaField
                key={base}
                label="Descrição"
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
          </div>
          <fieldset className="flex min-w-0 flex-col gap-2">
            <legend className="mb-1 font-semibold">Links</legend>
            {draft.links.map((link, index) => (
              <div key={link.key} className="flex min-w-0 flex-col gap-x-3 sm:flex-row sm:items-start">
                <TextField
                  label={`Nome do link ${String(index + 1)}`}
                  name={`label-${link.key}`}
                  placeholder="Site"
                  value={link.label}
                  onChange={(event) => {
                    setLink(link.key, { label: event.currentTarget.value });
                  }}
                  error={errors[`label-${link.key}`]}
                  errorMessages={textMessages('linkLabel')}
                  className="sm:w-48 sm:flex-none"
                />
                <TextField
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
              <Button
                variant="on-gold"
                className="gap-2 self-start"
                onClick={() => {
                  update({ links: [...draft.links, { key: newKey(), label: '', url: '' }] });
                }}
              >
                <DiaryIcon name="plus" />
                Adicionar link
              </Button>
            ) : (
              <p className="text-sm">Limite de {partnerLimits.links} links.</p>
            )}
          </fieldset>
        </div>
      </Tile>
      <Tile tone="dark" labelledBy={couponsId} className="md:col-span-4 md:row-start-4 md:min-h-0">
        <div className="flex items-center gap-2">
          <h2 id={couponsId} className="mr-auto text-card-title font-bold">
            Cupons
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
          <p className="text-sm text-green-gray">Nenhum cupom. Um cupom dá aos membros um desconto no seu site.</p>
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
      <Tile tone="deep-green" labelledBy={showcaseId} className="md:col-span-8 md:row-start-4 md:min-h-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id={showcaseId} className="text-card-title font-bold">
            Vitrine
          </h2>
          <span className="mr-auto text-[0.8125rem] text-green-gray">
            {draft.products.length === 1 ? '1 produto' : `${String(draft.products.length)} produtos`} · sem preço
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
              Adicionar produto
            </Button>
          ) : (
            <p className="text-sm text-green-gray">Limite de {partnerLimits.products} produtos.</p>
          )}
        </div>
        {draft.products.length === 0 ? (
          <p className="text-sm text-green-gray">A vitrine está vazia. Mostre aos membros o que você oferece.</p>
        ) : (
          <ol aria-label="Produtos, na ordem da vitrine" className="grid min-h-0 grid-cols-1 gap-2 sm:grid-cols-2 md:scroll-inside lg:grid-cols-3">
            {draft.products.map((product, index) => (
              <li
                key={product.id ?? `${product.name}-${String(index)}`}
                className="flex min-w-0 flex-col gap-2 rounded-[1.375rem] border border-transparent bg-plant-black/28 p-2.5"
              >
                <PhotoPlaceholder className="h-20 w-full" />
                <span className="font-semibold wrap-anywhere">{product.name}</span>
                {product.description !== '' && <span className="text-[0.8125rem] wrap-anywhere text-off-white/85">{product.description}</span>}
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
      <div className="flex flex-col gap-2 md:col-span-5 md:col-start-8 md:row-start-1 md:items-end">
        <div className="flex flex-wrap gap-2 md:justify-end">
          {discardable && (
            <Button
              variant="danger"
              onClick={() => {
                setDialog({ kind: 'discard' });
              }}
            >
              Descartar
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
            {save.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
          <Button
            onClick={() => {
              if (!busy && checked()) {
                submit.mutate();
              }
            }}
          >
            {submit.isPending ? 'Enviando…' : 'Enviar para revisão'}
          </Button>
        </div>
        <RequestAlert error={failure} errorMessages={failureMessages} className="w-full md:max-w-md" />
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
      {dialog?.kind === 'discard' && (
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
              discard.mutate();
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
