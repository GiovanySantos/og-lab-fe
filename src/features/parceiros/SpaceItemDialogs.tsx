import { useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';

import { Button } from '../../components/Button';
import { FormDialog } from '../../components/FormDialog';
import { TextAreaField } from '../../components/TextAreaField';
import { TextField } from '../../components/TextField';
import { reportFirstInvalid, useFieldAlert } from '../../components/useFieldAlert';
import {
  type CouponInput,
  type ProductInput,
  couponCodeError,
  couponMessages,
  couponPercentError,
  linkUrlError,
  linkUrlMessage,
  partnerLimits,
  partnerTextError,
} from './api/partnersContract';
import type { SectionProfile } from './sectionProfiles';
import { PhotoPlaceholder } from './spaceParts';
import { dayError, dayMessage, textMessages } from './spaceFields';

const formText = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === 'string' ? value : '';
};

const clean = (value: string) => value.normalize('NFC').trim();

/**
 * «Novo cupom» and «Editar cupom»: the percentage, the code (capitals and digits, distinct in the
 * space), what it covers and an optional last day. The change goes into the draft; «Salvar»
 * sends it. An existing coupon can be removed here.
 */
export function CouponDialog({
  coupon,
  otherCodes,
  onDone,
  onRemove,
  onCancel,
}: {
  readonly coupon: CouponInput | null;
  readonly otherCodes: readonly string[];
  readonly onDone: (coupon: CouponInput) => void;
  readonly onRemove: () => void;
  readonly onCancel: () => void;
}) {
  const noteId = useId();
  const percentRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const scopeRef = useRef<HTMLInputElement>(null);
  const dayRef = useRef<HTMLInputElement>(null);
  const fieldAlert = useFieldAlert();
  const [errors, setErrors] = useState<Readonly<Record<string, string | undefined>>>({});

  return (
    <FormDialog
      title={coupon === null ? 'Novo cupom' : `Editar cupom ${coupon.code}`}
      describedBy={noteId}
      submitLabel={coupon === null ? 'Adicionar' : 'Aplicar'}
      pendingLabel="Aplicando…"
      fieldAlert={fieldAlert.text}
      initialFocusRef={percentRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const percentText = formText(form, 'percent').trim();
        const code = formText(form, 'code').trim().toLocaleUpperCase('pt-BR');
        const scope = formText(form, 'scope');
        const day = formText(form, 'validUntil').trim();
        const percent = /^\d{1,3}$/.test(percentText) ? Number(percentText) : Number.NaN;
        const found = {
          percent: couponPercentError(percent),
          code: couponCodeError(code, otherCodes),
          scope: partnerTextError('couponScope', scope),
          validUntil: dayError(day),
        };

        flushSync(() => {
          setErrors(found);
          fieldAlert.clear();
        });
        const invalid = reportFirstInvalid(
          [
            { input: percentRef.current, error: found.percent },
            { input: codeRef.current, error: found.code },
            { input: scopeRef.current, error: found.scope },
            { input: dayRef.current, error: found.validUntil },
          ],
          fieldAlert.announceLater,
        );

        if (!invalid) {
          onDone({ id: coupon?.id ?? null, percent, code, scope: clean(scope), validUntil: day === '' ? null : day });
        }
      }}
    >
      <p id={noteId} className="text-sm text-green-gray">
        O cupom entra no rascunho. Os membros só o veem depois que a moderação aprovar.
      </p>
      <TextField need="required"
        ref={percentRef}
        label="Desconto (%)"
        name="percent"
        inputMode="numeric"
        defaultValue={coupon === null ? '' : String(coupon.percent)}
        hint="Um número inteiro de 1 a 100."
        error={errors['percent']}
        errorMessages={[couponMessages.percent]}
      />
      <TextField need="required"
        ref={codeRef}
        label="Código"
        name="code"
        autoCapitalize="characters"
        defaultValue={coupon?.code ?? ''}
        hint="De 3 a 20 letras maiúsculas ou números."
        error={errors['code']}
        errorMessages={[couponMessages.code, couponMessages.repeated]}
      />
      <TextField need="required"
        ref={scopeRef}
        label="Vale para"
        name="scope"
        placeholder="Em todo o site"
        defaultValue={coupon?.scope ?? ''}
        error={errors['scope']}
        errorMessages={textMessages('couponScope')}
      />
      <TextField need="optional"
        ref={dayRef}
        label="Último dia"
        name="validUntil"
        type="date"
        defaultValue={coupon?.validUntil ?? ''}
        hint="Depois desse dia o cupom sai da página do parceiro sozinho."
        error={errors['validUntil']}
        errorMessages={[dayMessage]}
      />
      {coupon !== null && (
        <Button variant="danger" className="self-start" onClick={onRemove}>
          Remover este cupom
        </Button>
      )}
    </FormDialog>
  );
}

/**
 * «Adicionar produto» and «Editar produto» of the showcase: a name and a short description, no
 * price (owner, 2026-12-14). The photo stays a placeholder until there is image storage.
 */
export function ProductDialog({
  product,
  profile,
  onDone,
  onRemove,
  onCancel,
}: {
  readonly product: ProductInput | null;
  /** The section's words: «produto» in a showcase, «destaque» for a creator. */
  readonly profile: Pick<SectionProfile, 'productNoun' | 'productsNote'>;
  readonly onDone: (product: ProductInput) => void;
  readonly onRemove: () => void;
  readonly onCancel: () => void;
}) {
  const noteId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const urlRef = useRef<HTMLInputElement>(null);
  const fieldAlert = useFieldAlert();
  const [errors, setErrors] = useState<Readonly<Record<string, string | undefined>>>({});
  const noun = profile.productNoun;

  return (
    <FormDialog
      title={product === null ? `Adicionar ${noun}` : `Editar ${product.name}`}
      describedBy={noteId}
      submitLabel={product === null ? 'Adicionar' : 'Aplicar'}
      pendingLabel="Aplicando…"
      fieldAlert={fieldAlert.text}
      initialFocusRef={nameRef}
      onCancel={onCancel}
      onSubmit={(form) => {
        const name = formText(form, 'name');
        const description = formText(form, 'description');
        const url = formText(form, 'url').trim();
        const found = {
          name: partnerTextError('productName', name),
          description: partnerTextError('productDescription', description),
          url: url === '' ? undefined : linkUrlError(url),
        };

        flushSync(() => {
          setErrors(found);
          fieldAlert.clear();
        });
        const invalid = reportFirstInvalid(
          [
            { input: nameRef.current, error: found.name },
            { input: descriptionRef.current, error: found.description },
            { input: urlRef.current, error: found.url },
          ],
          fieldAlert.announceLater,
        );

        if (!invalid) {
          onDone({ id: product?.id ?? null, name: clean(name), description: clean(description), url: url === '' ? null : url });
        }
      }}
    >
      <div className="flex items-center gap-3">
        <PhotoPlaceholder className="size-20" />
        <p id={noteId} className="text-sm text-green-gray">
          {profile.productsNote}
        </p>
      </div>
      <TextField need="required"
        ref={nameRef}
        label="Nome"
        name="name"
        defaultValue={product?.name ?? ''}
        error={errors['name']}
        errorMessages={textMessages('productName')}
      />
      <TextAreaField need="optional"
        ref={descriptionRef}
        label="Descrição"
        name="description"
        maxLength={partnerLimits.productDescription.max}
        defaultValue={product?.description ?? ''}
        error={errors['description']}
        errorMessages={textMessages('productDescription')}
        sizeClassName="min-h-24"
      />
      <TextField need="optional"
        ref={urlRef}
        label="Link"
        name="url"
        type="url"
        placeholder="https://"
        hint="Onde os membros veem: o vídeo, o episódio ou a página."
        defaultValue={product?.url ?? ''}
        error={errors['url']}
        errorMessages={[linkUrlMessage]}
      />
      {product !== null && (
        <Button variant="danger" className="self-start" onClick={onRemove}>
          Remover este {noun}
        </Button>
      )}
    </FormDialog>
  );
}
