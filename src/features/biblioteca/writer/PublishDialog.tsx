import { type ReactNode, useState } from 'react';

import { FormDialog } from '../../../components/FormDialog';
import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { type CoverColor, type LibraryText, type TextDetails, coverColors, libraryLimits } from '../api/libraryContract';
import { Cover } from '../Cover';
import { type DetailsErrors, readDetailsForm } from '../editor/detailsForm';
import { AudienceFields } from '../editor/AudienceFields';
import { coverLabels } from '../libraryText';

interface PublishDialogProps {
  /** `publish` puts the text on the shelf; `details` only saves its details. */
  readonly mode: 'publish' | 'details';
  readonly text: LibraryText | null;
  readonly title: string;
  /** «5 capítulos · 18.200 palavras · …». */
  readonly summary: string;
  readonly pending: boolean;
  readonly error: string | undefined;
  readonly onSubmit: (details: TextDetails) => void;
  readonly onCancel: () => void;
}

function Choice({ label, value, children }: { readonly label: string; readonly value: string; readonly children: ReactNode }) {
  return (
    <details className="group border-b border-off-white/10 last:border-b-0">
      <summary className="flex min-h-13 cursor-pointer items-center gap-3 text-[15px]">
        <span className="flex-1">
          <span className="text-green-gray">{label}:</span> {value}
        </span>
        <span className="font-semibold text-success-green group-open:hidden">Mudar</span>
      </summary>
      <div className="flex flex-col gap-3 pb-4">{children}</div>
    </details>
  );
}

/**
 * «Publicar» (the canvas approved on 2026-12-29): the cover's colour and a summary up front;
 * who may read, the topic, the author and the description folded, already filled and all
 * optional. The same window saves the details of a text («Dados do texto»).
 */
export function PublishDialog({ mode, text, title, summary, pending, error, onSubmit, onCancel }: PublishDialogProps) {
  const [cover, setCover] = useState<CoverColor>(text?.cover ?? 'verde');
  const [errors, setErrors] = useState<DetailsErrors>({});
  const audience = text?.audience ?? null;

  return (
    <FormDialog
      title={mode === 'publish' ? `Publicar «${title}»` : 'Dados do texto'}
      submitLabel={mode === 'publish' ? 'Publicar agora' : 'Salvar'}
      pendingLabel={mode === 'publish' ? 'Publicando…' : 'Salvando…'}
      cancelLabel={mode === 'publish' ? 'Voltar ao texto' : 'Cancelar'}
      pending={pending}
      error={error}
      size="md"
      onCancel={onCancel}
      onSubmit={(form) => {
        form.set('title', title);
        const read = readDetailsForm(form, audience);
        if ('errors' in read) {
          setErrors(read.errors);
          return;
        }
        setErrors({});
        onSubmit(read.details);
      }}
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-start gap-5">
          <Cover text={{ title, author: '', topic: '', cover, creatorNickname: 'você' }} className="w-26 flex-none" />
          <div className="flex min-w-0 flex-col gap-2">
            <p className="text-sm text-green-gray">{summary}</p>
            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1 text-sm font-semibold">Cor da capa</legend>
              <div className="flex flex-wrap gap-2">
                {coverColors.map((color) => (
                  <label key={color} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-off-white/8 px-3 text-sm has-checked:bg-off-white/20">
                    <input
                      type="radio"
                      name="cover"
                      value={color}
                      checked={cover === color}
                      onChange={() => {
                        setCover(color);
                      }}
                      className="size-4 accent-success-green"
                    />
                    {coverLabels[color]}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
        </div>
        <div className="rounded-2xl bg-plant-black/30 px-4">
          <Choice label="Quem pode ler" value={audience === null ? 'todos os membros' : 'só quem você escolheu'}>
            <AudienceFields initial={audience} error={errors.audience} />
          </Choice>
          <Choice label="Tema" value={text === null || text.topic === '' ? 'nenhum' : text.topic}>
            <TextField need="optional" label="Tema" name="topic" autoComplete="off" hint="Agrupa a estante, como «Cultivo» ou «Genética»." defaultValue={text?.topic} error={errors.topic} />
          </Choice>
          <Choice label="Autoria e descrição" value={text === null || (text.author === '' && text.description === '') ? 'você, sem descrição' : [text.author || 'você', text.description === '' ? 'sem descrição' : 'com descrição'].join(', ')}>
            <TextField need="optional" label="Autoria" name="author" autoComplete="off" hint="Quem escreveu a obra, se não foi você." defaultValue={text?.author} error={errors.author} />
            <TextAreaField need="optional"
              label="Descrição curta"
              name="description"
              maxLength={libraryLimits.description}
              defaultValue={text?.description ?? ''}
              error={errors.description}
              sizeClassName="min-h-24"
            />
          </Choice>
        </div>
        {errors.title !== undefined && <p className="text-sm text-alert-red">{errors.title}</p>}
        <p className="text-sm leading-normal text-green-gray">
          {mode === 'publish'
            ? 'Tudo isso é opcional e dá para mudar depois. Depois de publicado, o que você corrigir no texto só chega aos leitores quando você tocar em «Atualizar».'
            : 'O título se muda no próprio texto, acima dele.'}
        </p>
      </div>
    </FormDialog>
  );
}
