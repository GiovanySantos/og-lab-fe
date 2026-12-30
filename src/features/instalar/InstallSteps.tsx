import type { ReactNode } from 'react';

import { Button } from '../../components/Button';
import { Dialog } from '../../components/Dialog';
import type { InstallPlatform } from './installApp';

/** Safari's share icon, as its toolbar draws it, so the step points at what the person sees. */
function ShareIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="inline-block align-[-3px]"
    >
      <path d="M12 3v12" />
      <path d="m8 7 4-4 4 4" />
      <path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" />
    </svg>
  );
}

const stepsByPlatform: Readonly<Record<InstallPlatform, readonly { readonly id: string; readonly text: ReactNode }[]>> = {
  ios: [
    {
      id: 'share',
      text: (
        <>
          Toque em <strong>Compartilhar</strong> <ShareIcon /> na barra do Safari. Se a barra não aparecer, toque antes em{' '}
          <strong>•••</strong>.
        </>
      ),
    },
    {
      id: 'add',
      text: (
        <>
          Role a lista e toque em <strong>Adicionar à Tela de Início</strong>.
        </>
      ),
    },
    {
      id: 'confirm',
      text: (
        <>
          Toque em <strong>Adicionar</strong>. O OGLAB aparece na sua tela inicial.
        </>
      ),
    },
  ],
  android: [
    {
      id: 'menu',
      text: (
        <>
          Toque no menu <strong>⋮</strong> do navegador, no canto de cima.
        </>
      ),
    },
    {
      id: 'install',
      text: (
        <>
          Toque em <strong>Instalar app</strong> ou <strong>Adicionar à tela inicial</strong>.
        </>
      ),
    },
    {
      id: 'confirm',
      text: (
        <>
          Confirme em <strong>Instalar</strong>. O OGLAB aparece na sua tela inicial.
        </>
      ),
    },
  ],
};

/** The steps, for a phone whose browser gives the page no install prompt (always an iPhone). */
export function InstallSteps({ platform, onClose }: { readonly platform: InstallPlatform; readonly onClose: () => void }) {
  return (
    <Dialog
      title="Instalar o OGLAB"
      onDismiss={onClose}
      footer={
        <Button className="w-full" onClick={onClose}>
          Entendi
        </Button>
      }
    >
      <ol className="mt-2 flex flex-col gap-3">
        {stepsByPlatform[platform].map((step, index) => (
          <li key={step.id} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex size-7 flex-none items-center justify-center rounded-full bg-success-green text-sm font-bold text-plant-black"
            >
              {index + 1}
            </span>
            <span className="pt-0.5">{step.text}</span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-green-gray">
        {platform === 'ios'
          ? 'Abriu o link pelo Instagram, WhatsApp ou outro app? Abra no Safari primeiro.'
          : 'Abriu o link por outro app? Abra no Chrome primeiro.'}
      </p>
    </Dialog>
  );
}
