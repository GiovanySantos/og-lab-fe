import { useQueryClient } from '@tanstack/react-query';

import { Button } from '../../../components/Button';
import { academyLiveApi, patchSummary } from './api/liveApi';
import { LiveIcon } from './liveIcons';
import { useOptimisticToggle } from './useOptimisticToggle';

interface NotifyNextButtonProps {
  /** `notifyNext` in `GET /academy/live`. */
  readonly notifyNext: boolean;
  readonly className?: string;
}

/**
 * «Me avise da próxima» when no class is marked (canvas «Academia OG», MainVazia): the app tells
 * the reader inside the app when one is scheduled, and the switch turns itself off then
 * (contract, readings chosen 8).
 */
export function NotifyNextButton({ notifyNext, className = '' }: NotifyNextButtonProps) {
  const queryClient = useQueryClient();
  const toggle = useOptimisticToggle({
    on: notifyNext,
    send: (on) => academyLiveApi.setNotifyNext(on),
    patch: (on) => {
      patchSummary(queryClient, (summary) => ({ ...summary, notifyNext: on }));
    },
    toastOn: 'Combinado: avisamos aqui no app quando marcarem a próxima aula.',
    toastOff: 'Aviso da próxima aula desligado.',
  });

  return (
    <Button variant="secondary" onClick={toggle.toggle} className={`gap-2 ${className}`}>
      <LiveIcon name={toggle.shown ? 'bell-on' : 'bell'} />
      {toggle.shown ? 'Aviso da próxima ativo' : 'Me avise da próxima'}
    </Button>
  );
}
