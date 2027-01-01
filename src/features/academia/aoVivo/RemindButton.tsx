import { useQueryClient } from '@tanstack/react-query';

import { Button } from '../../../components/Button';
import { academyLiveApi, patchSummary } from './api/liveApi';
import { LiveIcon } from './liveIcons';
import { useOptimisticToggle } from './useOptimisticToggle';

interface RemindButtonProps {
  readonly classId: string;
  /** The class's `reminded` in `GET /academy/live`. */
  readonly reminded: boolean;
  /** The class's title, read after «Lembrar» by screen readers, since a list holds many. */
  readonly title: string;
  /** Placement only, such as `w-full` on a phone. */
  readonly className?: string;
}

/**
 * «Lembrar» / «Lembrete ativo» on a class to come (canvas «Academia OG», MainProxima): the app
 * tells the reader inside the app when the room opens (contract, readings chosen 8; no e-mail or
 * push). It turns at once and turns back if og-lab-be refuses; pressed again, it turns the
 * reminder off. Its name changes with its state, so it carries no `aria-pressed`.
 */
export function RemindButton({ classId, reminded, title, className = '' }: RemindButtonProps) {
  const queryClient = useQueryClient();
  const toggle = useOptimisticToggle({
    on: reminded,
    send: (on) => academyLiveApi.setReminder(classId, on),
    patch: (on) => {
      patchSummary(queryClient, (summary) => ({
        ...summary,
        upcoming: summary.upcoming.map((item) => (item.id === classId ? { ...item, reminded: on } : item)),
      }));
    },
    toastOn: 'Lembrete ativo: avisamos aqui no app quando a sala abrir.',
    toastOff: 'Lembrete desligado.',
  });

  return (
    <Button variant="secondary" onClick={toggle.toggle} className={`gap-2 ${className}`}>
      <LiveIcon name={toggle.shown ? 'bell-on' : 'bell'} />
      <span>
        {toggle.shown ? 'Lembrete ativo' : 'Lembrar'}
        <span className="sr-only">: {title}</span>
      </span>
    </Button>
  );
}
