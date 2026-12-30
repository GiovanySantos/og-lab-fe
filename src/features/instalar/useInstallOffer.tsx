import { type ReactNode, useState, useSyncExternalStore } from 'react';

import { InstallSteps } from './InstallSteps';
import { type InstallPlatform, installPlatform, installState, isInstalledApp, openInstallPrompt, subscribeInstallState } from './installApp';

export interface InstallOffer {
  /** The phone the offer is for; `null` on a desktop, in the installed app or once installed. */
  readonly platform: InstallPlatform | null;
  /** One tap: Chrome's prompt when it handed one, otherwise the steps. */
  readonly install: () => void;
  /** The steps' dialog while it is open, else nothing; render it next to the button. */
  readonly steps: ReactNode;
}

/** The offer to install the app on this phone (`installApp.ts`). */
export function useInstallOffer(): InstallOffer {
  const { installed } = useSyncExternalStore(subscribeInstallState, installState);
  const [device] = useState(() => (isInstalledApp(window) ? null : installPlatform(navigator.userAgent)));
  const [stepsOpen, setStepsOpen] = useState(false);
  const platform = installed ? null : device;

  return {
    platform,
    install: () => {
      void openInstallPrompt().then((opened) => {
        if (!opened) {
          setStepsOpen(true);
        }
      });
    },
    steps:
      stepsOpen && device !== null ? (
        <InstallSteps
          platform={device}
          onClose={() => {
            setStepsOpen(false);
          }}
        />
      ) : null,
  };
}
