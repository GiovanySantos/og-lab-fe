import { useState } from 'react';

import { Button } from '../../components/Button';
import { Tile } from '../../components/Tile';
import { dismissInstallTile, installTileDismissed } from './installApp';
import { useInstallOffer } from './useInstallOffer';

/**
 * «Início»'s invitation, on a phone only (below `md`, and only on an iPhone or Android, never in
 * the installed app): «Instalar» opens Chrome's prompt or the steps, «Agora não» hides it on this
 * device for good, since «Mais» keeps «Instalar o app».
 */
export function InstallTile() {
  const { platform, install, steps } = useInstallOffer();
  const [dismissed, setDismissed] = useState(installTileDismissed);

  if (platform === null || dismissed) {
    return null;
  }
  return (
    <Tile tone="deep-green" label="Instalar o app" className="md:hidden">
      <div className="flex items-center gap-3">
        <img src="/icons/icon-192.png" alt="" width="48" height="48" className="size-12 flex-none rounded-xl" />
        <div className="flex min-w-0 flex-col">
          <p className="font-semibold">Instale o OGLAB no celular</p>
          <p className="text-sm text-green-gray">Abra direto da tela inicial, em tela cheia.</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={install}>
          Instalar
        </Button>
        <Button
          variant="secondary"
          className="flex-1"
          onClick={() => {
            dismissInstallTile();
            setDismissed(true);
          }}
        >
          Agora não
        </Button>
      </div>
      {steps}
    </Tile>
  );
}
