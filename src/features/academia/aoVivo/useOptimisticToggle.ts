import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { useToast } from '../../../components/toastContext';
import { academyLiveKeys } from './api/liveApi';

export interface OptimisticToggleOptions {
  /** The state og-lab-be last answered, from the summary. */
  readonly on: boolean;
  readonly send: (on: boolean) => Promise<null>;
  /** Applies the new state to the cached summary, so every screen that reads it agrees. */
  readonly patch: (on: boolean) => void;
  readonly toastOn: string;
  readonly toastOff: string;
}

/**
 * A switch that shows its new state at once and goes back to the old one if og-lab-be refuses:
 * the state shown is the one chosen until the summary reports it (or a newer one), and the
 * failed write's error toast says what happened (the app's mutation default).
 */
export function useOptimisticToggle({ on, send, patch, toastOn, toastOff }: OptimisticToggleOptions) {
  const queryClient = useQueryClient();
  const showToast = useToast();
  const [chosen, setChosen] = useState<{ readonly value: boolean; readonly from: boolean } | null>(null);
  const shown = chosen !== null && chosen.from === on ? chosen.value : on;
  const write = useMutation({
    mutationFn: send,
    onMutate: (value) => {
      setChosen({ value, from: on });
    },
    onSuccess: (_answer, value) => {
      patch(value);
      showToast(value ? toastOn : toastOff);
      void queryClient.invalidateQueries({ queryKey: academyLiveKeys.summary });
    },
    onError: () => {
      setChosen(null);
    },
  });

  return {
    shown,
    toggle: () => {
      if (!write.isPending) {
        write.mutate(!shown);
      }
    },
  };
}

