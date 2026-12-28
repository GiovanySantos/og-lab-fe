import { TextAreaField } from '../../../components/TextAreaField';
import { TextField } from '../../../components/TextField';
import { type CoverColor, coverColors, libraryLimits, type TextDetails } from '../api/libraryContract';
import type { DetailsErrors } from './detailsForm';
import { Cover } from '../Cover';
import { coverLabels } from '../libraryText';

interface TextDetailsFieldsProps {
  readonly initial?: TextDetails | undefined;
  readonly errors: DetailsErrors;
  readonly cover: CoverColor;
  readonly onCover: (cover: CoverColor) => void;
  /** The title, for the cover's preview. */
  readonly previewTitle: string;
  readonly onTitle: (title: string) => void;
}

/**
 * A text's details: title, author, topic, description and the cover's colour, with a preview.
 * Who may read it stays every member who may view the Biblioteca, or the rule it already has:
 * the levels, plans and functions are not listed for Professors yet.
 */
export function TextDetailsFields({ initial, errors, cover, onCover, previewTitle, onTitle }: TextDetailsFieldsProps) {
  return (
    <div className="flex flex-col gap-4">
      <TextField
        label="Título"
        name="title"
        autoComplete="off"
        defaultValue={initial?.title}
        error={errors.title}
        onChange={(event) => {
          onTitle(event.target.value);
        }}
      />
      <TextField label="Autoria (opcional)" name="author" autoComplete="off" hint="Quem escreveu a obra, se não foi você." defaultValue={initial?.author} error={errors.author} />
      <TextField label="Tema (opcional)" name="topic" autoComplete="off" hint="Agrupa a estante, como «Cultivo» ou «Genética»." defaultValue={initial?.topic} error={errors.topic} />
      <TextAreaField
        label="Descrição curta (opcional)"
        name="description"
        maxLength={libraryLimits.description}
        defaultValue={initial?.description ?? ''}
        error={errors.description}
        sizeClassName="min-h-24"
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Cor da capa</legend>
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-wrap gap-2">
            {coverColors.map((color) => (
              <label key={color} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg bg-off-white/8 px-3 has-checked:bg-off-white/20">
                <input
                  type="radio"
                  name="cover"
                  value={color}
                  checked={cover === color}
                  onChange={() => {
                    onCover(color);
                  }}
                  className="size-4 accent-success-green"
                />
                {coverLabels[color]}
              </label>
            ))}
          </div>
          <Cover
            text={{ title: previewTitle === '' ? 'Título do texto' : previewTitle, author: '', topic: '', cover, creatorNickname: 'você' }}
            className="w-24"
          />
        </div>
      </fieldset>
    </div>
  );
}
