import { useId, useRef } from 'react';

import { Button } from '../../../components/Button';
import { Dialog } from '../../../components/Dialog';
import type { PdfVerdict } from '../import/importModel';
import { lostFeatures } from '../import/importText';

interface PdfChoiceDialogProps {
  readonly fileName: string;
  readonly verdict: PdfVerdict;
  /** Its pages as images. */
  readonly onPages: () => void;
  /** Another file. */
  readonly onOtherFile: () => void;
  /** A designed PDF's text anyway, as the app splits it. */
  readonly onText: () => void;
  readonly onCancel: () => void;
}

/**
 * The pop-up of a PDF the app does not recommend (canvas approved on 2026-12-29, boards 5 and
 * 6): what kind it is, what entering it as pages means and what the readers lose, before anything
 * enters the text. Focus starts on «Escolher outro arquivo», which changes nothing.
 */
export function PdfChoiceDialog({ fileName, verdict, onPages, onOtherFile, onText, onCancel }: PdfChoiceDialogProps) {
  const describedBy = useId();
  const otherRef = useRef<HTMLButtonElement>(null);
  const scanned = verdict.kind === 'scanned';
  const name = fileName.replace(/\.pdf$/i, '');
  const pages = `${verdict.pages === 1 ? 'a única página' : `cada uma das ${verdict.pages.toLocaleString('pt-BR')} páginas`} entra como imagem, igual ao original`;

  return (
    <Dialog
      title={`«${name}» é um PDF ${scanned ? 'escaneado' : 'diagramado'}`}
      describedBy={describedBy}
      onDismiss={onCancel}
      initialFocusRef={otherRef}
      size="md"
      footer={
        <>
          <Button onClick={onPages}>Usar as páginas como imagem</Button>
          <Button ref={otherRef} variant="secondary" onClick={onOtherFile}>
            Escolher outro arquivo
          </Button>
        </>
      }
    >
      <p className="mt-1 text-xs font-bold tracking-wide text-og-gold uppercase">PDF não recomendado</p>
      <p id={describedBy} className="mt-3">
        {scanned
          ? `As páginas dele são fotos, sem texto que o app consiga ler. Se continuar, ${pages}.`
          : `O texto dele está misturado com a arte das páginas, então o app não consegue separar sem estragar a montagem. Se continuar, ${pages}${verdict.parts === null ? '' : `, e ${verdict.parts} aparecem no sumário`}.`}
      </p>
      <div className="mt-4 rounded-2xl bg-plant-black/30 px-4 py-3.5">
        <p className="font-bold">Nesse texto, os alunos não vão poder:</p>
        <ul className="mt-2 list-disc pl-5">
          {lostFeatures(verdict.kind).map((feature) => (
            <li key={feature} className="mb-1.5">
              {feature}
            </li>
          ))}
        </ul>
        {!scanned && <p className="mt-2.5 text-sm text-green-gray">Buscar palavras e ouvir em áudio continuam funcionando, pelo texto que o app guarda junto de cada página.</p>}
      </div>
      <p className="mt-4 text-sm text-green-gray">Para ter tudo isso, envie o mesmo conteúdo como Word, Google Docs ou um PDF de texto corrido.</p>
      {!scanned && (
        <button type="button" onClick={onText} className="mt-2 min-h-11 cursor-pointer text-sm font-semibold text-success-green underline">
          Separar só o texto mesmo assim
        </button>
      )}
    </Dialog>
  );
}
