import { type ClipboardEvent, useEffect, useId, useRef, useState } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import { TextAreaField } from '../../components/TextAreaField';
import { type ReportBody, type ReportKind, maxReportText, reportKinds, reportTextLength } from './betaContract';
import { type ReportServices, browserReportServices } from './reportServices';
import { type JournalEntry, journalEntries, templateOf } from './journal';
import { buildReport, reportAsText } from './report';

const stepLabel: Readonly<Record<JournalEntry['kind'], string>> = {
  page: 'abriu',
  tap: 'tocou',
  request: 'servidor',
  error: 'erro',
  notice: 'viu na tela',
  network: 'rede',
  visibility: 'app',
};

const blockedOptions: readonly { readonly value: boolean; readonly label: string }[] = [
  { value: true, label: 'Não, fiquei travado' },
  { value: false, label: 'Sim, deu para seguir' },
];

const choiceClasses = (chosen: boolean) =>
  `flex min-h-11 cursor-pointer items-center rounded-lg px-4 text-sm font-semibold has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-og-gold ${
    chosen ? 'bg-success-green text-plant-black' : 'bg-off-white/12 hover:bg-off-white/20'
  }`;

type Phase =
  | { readonly name: 'form' }
  | { readonly name: 'sending' }
  | { readonly name: 'sent'; readonly reference: string; readonly imageLost: boolean }
  | { readonly name: 'saved'; readonly body: ReportBody }
  | { readonly name: 'failed'; readonly body: ReportBody };

interface ReportDialogProps {
  readonly onClose: () => void;
  /** A report went to this device's outbox, to be sent later. */
  readonly onQueued: () => void;
  readonly services?: ReportServices;
}

/**
 * «Relatar um problema»: what happened, in the tester's words, an optional image (chosen or
 * pasted, members only), and what goes along on its own, which the tester can read in full before
 * sending (docs/specs/beta.md).
 */
export function ReportDialog({ onClose, onQueued, services = browserReportServices }: ReportDialogProps) {
  const [phase, setPhase] = useState<Phase>({ name: 'form' });
  const [kind, setKind] = useState<ReportKind>('broken');
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [image, setImage] = useState<{ readonly blob: Blob; readonly url: string } | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const guideId = useId();
  const [clientId] = useState(() => services.newId());
  const [entries] = useState(() => journalEntries());
  const [facts] = useState(() => services.facts());
  const [pathname] = useState(() => window.location.pathname);
  const failures = entries.filter((entry) => entry.bad).length;

  useEffect(() => {
    let live = true;
    void services.token().then((token) => {
      if (live) {
        setSignedIn(token !== null);
      }
    });
    return () => {
      live = false;
    };
  }, [services]);

  useEffect(
    () => () => {
      if (image !== null) {
        URL.revokeObjectURL(image.url);
      }
    },
    [image],
  );

  const take = async (file: Blob) => {
    setImageError(null);
    try {
      const reduced = await services.reduce(file);
      setImage({ blob: reduced, url: URL.createObjectURL(reduced) });
    } catch {
      setImageError('Não foi possível ler essa imagem. Tente outra.');
    }
  };

  const paste = (event: ClipboardEvent<HTMLElement>) => {
    const file = [...event.clipboardData.items].find((item) => item.type.startsWith('image/'))?.getAsFile() ?? null;
    if (file !== null && signedIn !== false && event.clipboardData.getData('text/plain') === '') {
      event.preventDefault();
      void take(file);
    }
  };

  const send = async () => {
    const text = textRef.current?.value ?? '';
    const length = reportTextLength(text);
    if (length === 0 || length > maxReportText) {
      setError(length === 0 ? 'Escreva o que aconteceu.' : `Use no máximo ${maxReportText.toLocaleString('pt-BR')} caracteres.`);
      textRef.current?.focus();
      return;
    }
    setError(undefined);
    setPhase({ name: 'sending' });

    const token = await services.token();
    let imageId: string | null = null;
    let imageLost = false;
    if (image !== null && token !== null) {
      try {
        imageId = await services.upload(image.blob);
      } catch {
        imageLost = true;
      }
    }
    const body = buildReport({
      clientId,
      kind,
      blocked,
      text,
      imageId,
      pathname,
      appVersion: services.appVersion(),
      device: facts,
      entries,
    });
    const result = await services.deliver(body, token);

    if (result.kind === 'stored') {
      setPhase({ name: 'sent', reference: result.reference, imageLost: imageLost || (image !== null && imageId === null) });
    } else if (result.kind === 'retry' && services.keep(body)) {
      onQueued();
      setPhase({ name: 'saved', body });
    } else {
      setPhase({ name: 'failed', body });
    }
  };

  const copyButton = (body: ReportBody) => (
    <Button
      variant="secondary"
      onClick={() => {
        services.copy(reportAsText(body)).then(
          () => {
            setCopied(true);
          },
          () => {
            setCopied(false);
          },
        );
      }}
    >
      Copiar relato
    </Button>
  );
  const copyNote =
    copied === null ? null : (
      <p role="status" className="mt-3 text-sm text-green-gray">
        {copied ? 'Relato copiado.' : 'Não foi possível copiar neste navegador.'}
      </p>
    );

  if (phase.name === 'sent') {
    return (
      <Dialog title="Relato enviado" onDismiss={onClose} footer={<Button onClick={onClose}>Voltar ao app</Button>}>
        <div data-beta-reporter="">
          <p className="mb-3">
            Obrigado! Seu relato chegou à equipe com o número <b className="text-og-gold">{phase.reference}</b>.
          </p>
          {phase.imageLost && <p className="mb-3">A imagem não pôde ir junto, mas o relato chegou.</p>}
          <p className="text-green-gray">Pode continuar usando o app normalmente.</p>
        </div>
      </Dialog>
    );
  }

  if (phase.name === 'saved' || phase.name === 'failed') {
    const saved = phase.name === 'saved';
    return (
      <Dialog
        title={saved ? 'Guardamos seu relato' : 'Não foi possível enviar'}
        onDismiss={onClose}
        footer={
          <>
            <Button onClick={onClose}>Entendi</Button>
            {copyButton(phase.body)}
          </>
        }
      >
        <div data-beta-reporter="">
          <p className="mb-3">
            {saved
              ? 'O servidor não respondeu agora. O relato ficou guardado neste aparelho e vai sozinho assim que a conexão voltar, mesmo se você fechar o app.'
              : 'O relato não pôde ser enviado nem guardado neste aparelho.'}
          </p>
          <p className="text-green-gray">Se for urgente, use «Copiar relato» e mande para a equipe pelo grupo do beta.</p>
          {copyNote}
        </div>
      </Dialog>
    );
  }

  const sending = phase.name === 'sending';
  return (
    <Dialog
      title="Relatar um problema"
      describedBy={guideId}
      onDismiss={onClose}
      busy={sending}
      size="md"
      initialFocusRef={textRef}
      onSubmit={(event) => {
        event.preventDefault();
        if (!sending) {
          void send();
        }
      }}
      footer={
        <>
          <Button type="submit">
            {sending ? 'Enviando…' : 'Enviar relato'}
          </Button>
          <Button variant="secondary" onClick={sending ? undefined : onClose}>
            Cancelar
          </Button>
        </>
      }
    >
      <div data-beta-reporter="" className="flex flex-col gap-5" onPaste={paste}>
        <div id={guideId} className="rounded-xl bg-plant-black/40 p-4 text-sm">
          <p className="mb-2 font-semibold">Como escrever um relato que ajuda</p>
          <ol className="mb-2 list-decimal space-y-0.5 pl-5">
            <li>O que você estava tentando fazer?</li>
            <li>O que aconteceu?</li>
            <li>O que você esperava que acontecesse?</li>
          </ol>
          <p className="text-green-gray">
            Ex.: «Tentei mandar uma foto no meu diário. Ficou carregando e a foto não apareceu. Esperava ver a foto na
            conversa.» A tela, o aparelho e seus últimos passos já vão junto: não precisa descrever.
          </p>
        </div>

        <fieldset>
          <legend className="mb-2 font-semibold">O que aconteceu</legend>
          <div className="flex flex-wrap gap-2">
            {reportKinds.map((option) => (
              <label key={option.value} className={choiceClasses(kind === option.value)}>
                <input
                  type="radio"
                  name="beta-kind"
                  value={option.value}
                  checked={kind === option.value}
                  onChange={() => {
                    setKind(option.value);
                  }}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <TextAreaField need="required"
          ref={textRef}
          label="Descreva"
          name="text"
          maxLength={maxReportText}
          error={error}
          placeholder="Tentei… Aconteceu… Esperava…"
        />

        <div>
          <p className="mb-2 font-semibold">
            Imagem <span className="font-normal text-green-gray">(opcional)</span>
          </p>
          {signedIn === false ? (
            <p className="text-sm text-green-gray">Para anexar uma imagem, entre na sua conta. O relato vai sem ela.</p>
          ) : image === null ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="secondary" onClick={() => fileRef.current?.click()}>
                Anexar imagem
              </Button>
              <span className="text-sm text-green-gray">ou cole um print aqui (Ctrl+V)</span>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <img src={image.url} alt="Imagem anexada" className="h-20 w-28 rounded-lg object-cover" />
              <Button
                variant="secondary"
                onClick={() => {
                  setImage(null);
                }}
              >
                Remover imagem
              </Button>
            </div>
          )}
          {imageError !== null && (
            <p role="alert" className="mt-2 text-sm font-semibold text-og-gold">
              {imageError}
            </p>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label="Escolher imagem"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file !== undefined) {
                void take(file);
              }
            }}
          />
        </div>

        <fieldset>
          <legend className="mb-2 font-semibold">Você conseguiu continuar?</legend>
          <div className="flex flex-wrap gap-2">
            {blockedOptions.map((option) => (
              <label key={option.label} className={choiceClasses(blocked === option.value)}>
                <input
                  type="radio"
                  name="beta-blocked"
                  checked={blocked === option.value}
                  onChange={() => {
                    setBlocked(option.value);
                  }}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="rounded-xl bg-plant-black/40 p-4 text-sm">
          <p className="mb-1 font-semibold">Vai junto automaticamente</p>
          <p className="text-green-gray">
            A tela <code className="text-off-white">{templateOf(pathname)}</code>, {facts[0]?.value ?? 'o navegador'}, e seus
            últimos {entries.length} passos{failures > 0 ? `, ${String(failures)} deles com falha` : ''}. Nunca vai o que você
            digitou em outros campos, senhas ou mensagens.
          </p>
          <button
            type="button"
            aria-expanded={showAll}
            onClick={() => {
              setShowAll(!showAll);
            }}
            className="mt-2 min-h-11 cursor-pointer font-semibold text-success-green underline underline-offset-4"
          >
            {showAll ? 'Esconder detalhes' : 'Ver tudo o que vai junto'}
          </button>
          {showAll && (
            <div className="mt-2 flex flex-col gap-3">
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                <dt className="text-green-gray">Página</dt>
                <dd className="break-all">{pathname}</dd>
                {facts.map((fact) => (
                  <div key={fact.label} className="contents">
                    <dt className="text-green-gray">{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
                <dt className="text-green-gray">Conta</dt>
                <dd>
                  {signedIn === true
                    ? 'seu @apelido, seus papéis e quando a sessão começou (o servidor completa)'
                    : 'nenhuma: você não entrou, então o relato vai sem o seu nome'}
                </dd>
              </dl>
              <ol aria-label="Seus últimos passos" className="flex flex-col gap-1 font-mono text-xs">
                {entries.map((entry, index) => (
                  <li key={index} className={entry.bad ? 'text-og-gold' : ''}>
                    {new Date(entry.time).toLocaleTimeString('pt-BR')} · {stepLabel[entry.kind]} · {entry.text}
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
