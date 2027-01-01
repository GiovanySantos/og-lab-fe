import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type ReactNode, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';

import { Button } from '../../components/Button';
import { ConfirmDialog, RequestAlert } from '../../components/ConfirmDialog';
import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { Tile, TilePlaceholder } from '../../components/Tile';
import { useToast } from '../../components/toastContext';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import { HttpError } from '../../lib/http';
import { BodyState } from '../diarios/diaryParts';
import { DiaryIcon } from '../diarios/diaryIcons';
import { partnerReviewApi, partnerReviewKeys, storeReview, useReview } from './api/partnerReviewApi';
import {
  type PartnerContent,
  type PartnerCoupon,
  type PartnerProduct,
  type PartnerReview,
  type ReviewState,
  isPartnerRefusal,
  partnerFailureMessage,
  partnerFailureTexts,
  partnerLimits,
  partnerTextError,
} from './api/partnersContract';
import { parceirosPaths } from './parceirosPaths';
import { PhotoPlaceholder, SpaceAvatar } from './spaceParts';
import { couponLine, diffContent, joinList, sectionRoles, timeAgo, todayInSaoPaulo } from './spaceText';
import { textMessages } from './spaceFields';

const failureMessages: readonly string[] = Object.values(partnerFailureTexts);

const stateTexts: Readonly<Record<ReviewState, string>> = {
  pending: 'Aguardando revisão.',
  editing: 'O dono está editando: nada aguarda revisão.',
  refused: 'A última revisão foi recusada: nada aguarda revisão.',
  approved: 'Publicado: nada aguarda revisão.',
};

/** A reason is one paragraph: `partnerTextError` counts a line break as a forbidden character, this says it plainly. */
const lineBreakMessage = 'Escreva o motivo num parágrafo só, sem quebra de linha.';

const backLinkClasses = 'inline-flex min-h-11 items-center self-start text-sm font-semibold text-success-green underline-offset-4 hover:underline';

/**
 * The detail of the moderation (canvas `ModeracaoM1`, `ModeracaoM1Celular`): who sent it and
 * when, what the sending changes item by item and what it keeps, then «Aprovar», «Recusar com
 * motivo» and «Pausar parceiro» (or «Reativar parceiro»). Each decision sends the `updatedAt` it
 * read; a stale or no longer pending answer reads the review again and says so.
 */
export function ReviewDetail({ id, titleId }: { readonly id: string; readonly titleId: string }) {
  const review = useReview(id);

  return (
    <Tile tone="dark" labelledBy={titleId} className="md:col-span-8 md:min-h-0">
      <Link to={parceirosPaths.moderation} className={`${backLinkClasses} md:hidden`}>
        ‹ Fila de revisão
      </Link>
      {review.isPending ? (
        <div role="status" className="flex flex-col gap-2">
          <span className="sr-only">Carregando a revisão…</span>
          <h2 id={titleId} className="sr-only">
            Revisão
          </h2>
          <TilePlaceholder className="h-16" />
          <TilePlaceholder className="h-40" />
        </div>
      ) : review.isError ? (
        <>
          <h2 id={titleId} className="sr-only">
            Revisão
          </h2>
          {isPartnerRefusal(review.error, 'notFound') || (review.error instanceof HttpError && review.error.status === 400) ? (
            <BodyState role="alert" icon={<DiaryIcon name="alert" />} title={partnerFailureTexts.notFound} />
          ) : (
            <BodyState
              role="alert"
              icon={<DiaryIcon name="alert" />}
              title={partnerFailureMessage(review.error)}
              hint="Tente de novo em alguns segundos."
            >
              <Button
                variant="secondary"
                onClick={() => {
                  void review.refetch();
                }}
              >
                Tentar novamente
              </Button>
            </BodyState>
          )}
        </>
      ) : (
        <LoadedReview review={review.data} titleId={titleId} />
      )}
    </Tile>
  );
}

type Dialog = 'refuse' | 'pause' | 'unpause' | null;

function LoadedReview({ review, titleId }: { readonly review: PartnerReview; readonly titleId: string }) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const content = review.proposed ?? review.published;
  const name = content?.name ?? 'Espaço sem nome';
  const sent = review.submittedAt === null ? '' : ` ${timeAgo(review.submittedAt)}`;

  const reread = (error: Error) => {
    if (isPartnerRefusal(error, 'stale') || isPartnerRefusal(error, 'notPending') || isPartnerRefusal(error, 'notFound')) {
      void queryClient.invalidateQueries({ queryKey: partnerReviewKeys.review(review.id) });
      void queryClient.invalidateQueries({ queryKey: partnerReviewKeys.queues });
    }
  };

  const decided = (updated: PartnerReview, message: string) => {
    storeReview(queryClient, updated);
    setDialog(null);
    setFailure(undefined);
    showToast(message);
  };

  const approve = useMutation({
    mutationFn: () => partnerReviewApi.approve(review),
    onSuccess: (updated) => {
      decided(updated, `«${name}» aprovado e publicado.`);
    },
    onError: (error) => {
      reread(error);
      setFailure(partnerFailureMessage(error));
    },
  });

  const unpause = useMutation({
    mutationFn: () => partnerReviewApi.pause(review, null),
    onSuccess: (updated) => {
      decided(updated, `«${name}» reativado: os membros voltam a vê-lo.`);
    },
    onError: reread,
  });

  return (
    <>
      <div className="flex items-start gap-3">
        <SpaceAvatar name={name} />
        <div className="flex min-w-0 flex-col">
          <h2 id={titleId} tabIndex={-1} className="text-card-title font-bold wrap-anywhere">
            {name}
          </h2>
          <p className="text-[0.8125rem] text-green-gray">
            {sectionRoles[review.section.id]} · enviado por @{review.owner.nickname}
            {sent}
            {review.published !== null && !review.paused && (
              <>
                {' · '}
                <Link to={parceirosPaths.partner(review.id)} className="font-semibold text-success-green underline-offset-4 hover:underline">
                  ver o espaço publicado
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
      {review.paused && (
        <p className="rounded-[1.375rem] border border-transparent bg-alert-surface px-4.5 py-3 text-sm wrap-anywhere">
          <strong>Pausado.</strong> Os membros não veem este espaço. Motivo: {review.pauseReason}
        </p>
      )}
      <div className="flex min-h-0 flex-col gap-2.5 md:scroll-inside">
        {review.proposed === null ? (
          <p className="rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-3 text-sm">{stateTexts[review.reviewState]}</p>
        ) : review.published === null ? (
          <NewSpaceChanges content={review.proposed} />
        ) : (
          <Changes proposed={review.proposed} published={review.published} />
        )}
      </div>
      <div className="mt-auto flex flex-col gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-2">
          {review.paused ? (
            <Button
              variant="secondary"
              onClick={() => {
                unpause.reset();
                setDialog('unpause');
              }}
            >
              Reativar parceiro
            </Button>
          ) : (
            <Button
              variant="danger"
              onClick={() => {
                setDialog('pause');
              }}
            >
              Pausar parceiro
            </Button>
          )}
          {review.reviewState === 'pending' && (
            <span className="flex flex-wrap gap-2 md:ml-auto">
              <Button
                variant="secondary"
                onClick={() => {
                  setDialog('refuse');
                }}
              >
                Recusar com motivo
              </Button>
              <Button
                onClick={() => {
                  if (!approve.isPending) {
                    setFailure(undefined);
                    approve.mutate();
                  }
                }}
              >
                {approve.isPending ? 'Aprovando…' : 'Aprovar'}
              </Button>
            </span>
          )}
        </div>
        <RequestAlert error={failure} errorMessages={failureMessages} />
      </div>
      {dialog === 'refuse' && (
        <ReasonDialog
          title={`Recusar a revisão de ${name}?`}
          message="O dono vê o motivo, nunca quem decidiu. A versão publicada segue como está."
          submitLabel="Recusar"
          pendingLabel="Recusando…"
          send={(reason) => partnerReviewApi.refuse(review, reason)}
          onDone={(updated) => {
            decided(updated, `Revisão de «${name}» recusada.`);
          }}
          onFailed={reread}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog === 'pause' && (
        <ReasonDialog
          title={`Pausar ${name}?`}
          message="O espaço some para os membros até ser reativado. O dono vê o motivo, nunca quem decidiu."
          submitLabel="Pausar parceiro"
          pendingLabel="Pausando…"
          send={(reason) => partnerReviewApi.pause(review, reason)}
          onDone={(updated) => {
            decided(updated, `«${name}» pausado.`);
          }}
          onFailed={reread}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
      {dialog === 'unpause' && (
        <ConfirmDialog
          title={`Reativar ${name}?`}
          message="O espaço volta a aparecer para os membros, com a versão publicada."
          confirmLabel="Reativar"
          pendingLabel="Reativando…"
          pending={unpause.isPending}
          error={unpause.isError ? partnerFailureMessage(unpause.error) : undefined}
          errorMessages={failureMessages}
          onConfirm={() => {
            unpause.mutate();
          }}
          onCancel={() => {
            setDialog(null);
          }}
        />
      )}
    </>
  );
}

/** A labelled block of the changes: «NOVO · CUPOM», «SEM MUDANÇA». */
function ChangeBlock({ label, children }: { readonly label: string; readonly children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2 rounded-[1.375rem] border border-transparent bg-plant-black/28 px-4 py-3">
      <h3 className="text-xs font-bold tracking-wide text-og-gold uppercase">{label}</h3>
      {children}
    </section>
  );
}

function CouponRow({ coupon, before }: { readonly coupon: PartnerCoupon; readonly before?: PartnerCoupon | undefined }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2.5">
      <span className="text-lg font-bold text-og-gold">{coupon.percent}%</span>
      <code className="font-semibold wrap-anywhere">{coupon.code}</code>
      <span className="text-[0.8125rem] wrap-anywhere text-green-gray">{couponLine(coupon, todayInSaoPaulo())}</span>
      {before !== undefined && (
        <span className="w-full text-[0.8125rem] wrap-anywhere text-off-white/85">
          Antes: {before.percent}% {before.code} · {couponLine(before, todayInSaoPaulo())}
        </span>
      )}
    </li>
  );
}

function ProductRow({ product }: { readonly product: PartnerProduct }) {
  return (
    <li className="flex items-center gap-3">
      <PhotoPlaceholder className="size-14" />
      <span className="flex min-w-0 flex-col">
        <span className="font-semibold wrap-anywhere">{product.name}</span>
        {product.description !== '' && <span className="text-[0.8125rem] wrap-anywhere text-off-white/85">{product.description}</span>}
      </span>
    </li>
  );
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : `${String(count)} ${many}`);

function profileText(content: PartnerContent, field: string): string {
  switch (field) {
    case 'nome':
      return content.name;
    case 'chamada':
      return content.headline;
    case 'descrição':
      return content.description;
    case 'local':
      return content.location;
    case 'entrega':
      return content.delivery;
    default:
      return content.tags.join(', ');
  }
}

/** A sending on top of a published space: each change against it, then what it keeps. */
function Changes({ proposed, published }: { readonly proposed: PartnerContent; readonly published: PartnerContent }) {
  const diff = diffContent(proposed, published);
  const before = new Map(published.coupons.map((coupon) => [coupon.id, coupon]));

  return (
    <>
      {diff.profile.length > 0 && (
        <ChangeBlock label={`Mudou · perfil (${joinList(diff.profile)})`}>
          <dl className="flex flex-col gap-2 text-sm">
            {diff.profile.map((field) => (
              <div key={field} className="flex flex-col gap-0.5">
                <dt className="font-semibold first-letter:uppercase">{field}</dt>
                <dd className="whitespace-pre-line wrap-anywhere">
                  <span className="text-green-gray">Antes: </span>
                  {profileText(published, field) || '(vazio)'}
                </dd>
                <dd className="whitespace-pre-line wrap-anywhere">
                  <span className="text-green-gray">Agora: </span>
                  {profileText(proposed, field) || '(vazio)'}
                </dd>
              </div>
            ))}
          </dl>
        </ChangeBlock>
      )}
      {diff.links && (
        <ChangeBlock label="Mudou · links">
          <LinkList content={proposed} />
          <p className="text-[0.8125rem] wrap-anywhere text-green-gray">
            Antes: {published.links.length === 0 ? 'nenhum link' : published.links.map((link) => `${link.label} (${link.url})`).join(', ')}
          </p>
        </ChangeBlock>
      )}
      {diff.coupons.added.length > 0 && (
        <ChangeBlock label={`Novo · ${plural(diff.coupons.added.length, 'cupom', 'cupons')}`}>
          <ul className="flex flex-col gap-1.5">
            {diff.coupons.added.map((coupon) => (
              <CouponRow key={coupon.id} coupon={coupon} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {diff.coupons.changed.length > 0 && (
        <ChangeBlock label={`Alterado · ${plural(diff.coupons.changed.length, 'cupom', 'cupons')}`}>
          <ul className="flex flex-col gap-1.5">
            {diff.coupons.changed.map((coupon) => (
              <CouponRow key={coupon.id} coupon={coupon} before={before.get(coupon.id)} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {diff.coupons.removed.length > 0 && (
        <ChangeBlock label={`Removido · ${plural(diff.coupons.removed.length, 'cupom', 'cupons')}`}>
          <ul className="flex flex-col gap-1.5">
            {diff.coupons.removed.map((coupon) => (
              <CouponRow key={coupon.id} coupon={coupon} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {diff.products.added.length > 0 && (
        <ChangeBlock label={`Novo · ${plural(diff.products.added.length, 'produto na vitrine', 'produtos na vitrine')}`}>
          <ul className="flex flex-col gap-2">
            {diff.products.added.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {diff.products.changed.length > 0 && (
        <ChangeBlock label={`Alterado · ${plural(diff.products.changed.length, 'produto', 'produtos')}`}>
          <ul className="flex flex-col gap-2">
            {diff.products.changed.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {diff.products.removed.length > 0 && (
        <ChangeBlock label={`Removido · ${plural(diff.products.removed.length, 'produto', 'produtos')}`}>
          <ul className="flex flex-col gap-2">
            {diff.products.removed.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {diff.unchanged !== null && (
        <ChangeBlock label="Sem mudança">
          <p className="text-sm first-letter:uppercase">{diff.unchanged}</p>
        </ChangeBlock>
      )}
    </>
  );
}

function LinkList({ content }: { readonly content: PartnerContent }) {
  return content.links.length === 0 ? (
    <p className="text-sm">Nenhum link.</p>
  ) : (
    <ul className="flex flex-col gap-1 text-sm">
      {content.links.map((link) => (
        <li key={`${link.label}-${link.url}`} className="wrap-anywhere">
          <span className="font-semibold">{link.label}</span>: {link.url}
        </li>
      ))}
    </ul>
  );
}

/** A space never published: the whole proposal, as members would see it once approved. */
function NewSpaceChanges({ content }: { readonly content: PartnerContent }) {
  return (
    <>
      <ChangeBlock label="Espaço novo · perfil">
        <p className="font-semibold wrap-anywhere">{content.headline}</p>
        <p className="text-sm whitespace-pre-line wrap-anywhere">{content.description}</p>
        {(content.location !== '' || content.delivery !== '') && (
          <p className="text-[0.8125rem] text-green-gray">
            {[content.location, content.delivery === '' ? '' : `Entrega: ${content.delivery}`].filter((part) => part !== '').join(' · ')}
          </p>
        )}
        {content.tags.length > 0 && <p className="text-[0.8125rem] text-green-gray">Etiquetas: {content.tags.join(', ')}</p>}
      </ChangeBlock>
      <ChangeBlock label="Espaço novo · links">
        <LinkList content={content} />
      </ChangeBlock>
      {content.coupons.length > 0 && (
        <ChangeBlock label={`Espaço novo · ${plural(content.coupons.length, 'cupom', 'cupons')}`}>
          <ul className="flex flex-col gap-1.5">
            {content.coupons.map((coupon) => (
              <CouponRow key={coupon.id} coupon={coupon} />
            ))}
          </ul>
        </ChangeBlock>
      )}
      {content.products.length > 0 && (
        <ChangeBlock label={`Espaço novo · ${plural(content.products.length, 'produto', 'produtos')}`}>
          <ul className="flex flex-col gap-2">
            {content.products.map((product) => (
              <ProductRow key={product.id} product={product} />
            ))}
          </ul>
        </ChangeBlock>
      )}
    </>
  );
}

/**
 * «Recusar com motivo» and «Pausar parceiro»: a reason of 1 to 500 characters, with no line
 * break (contract, «Requests»), which the owner sees.
 */
function ReasonDialog({
  title,
  message,
  submitLabel,
  pendingLabel,
  send,
  onDone,
  onFailed,
  onCancel,
}: {
  readonly title: string;
  readonly message: string;
  readonly submitLabel: string;
  readonly pendingLabel: string;
  readonly send: (reason: string) => Promise<PartnerReview>;
  readonly onDone: (updated: PartnerReview) => void;
  readonly onFailed: (error: Error) => void;
  readonly onCancel: () => void;
}) {
  const noteId = useId();
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [fieldError, setFieldError] = useState<string | undefined>(undefined);
  const fieldAlert = useFieldAlert();
  const request = useMutation({ mutationFn: send, onSuccess: onDone, onError: onFailed });

  return (
    <FormDialog
      title={title}
      describedBy={noteId}
      submitLabel={submitLabel}
      pendingLabel={pendingLabel}
      pending={request.isPending}
      error={request.isError ? partnerFailureMessage(request.error) : undefined}
      errorMessages={failureMessages}
      fieldAlert={fieldAlert.text}
      initialFocusRef={reasonRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const value = form.get('reason');
        const reason = typeof value === 'string' ? value : '';
        const refused = /\n/u.test(reason.trim()) ? lineBreakMessage : partnerTextError('reason', reason);

        request.reset();
        flushSync(() => {
          setFieldError(refused);
          fieldAlert.clear();
        });
        if (!reportFirstInvalid([{ input: reasonRef.current, error: refused }], fieldAlert.announceLater)) {
          request.mutate(reason.normalize('NFC').trim());
        }
      }}
    >
      <p id={noteId} className="text-sm text-green-gray">
        {message}
      </p>
      <TextAreaField need="required"
        ref={reasonRef}
        label="Motivo"
        name="reason"
        maxLength={partnerLimits.reason.max}
        error={fieldError}
        errorMessages={[...textMessages('reason'), lineBreakMessage]}
        sizeClassName="min-h-24"
      />
    </FormDialog>
  );
}
