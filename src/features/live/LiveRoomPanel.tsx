import { type Ref, useId } from 'react';

import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { ErrorMessage } from '../../components/QueryStates';
import { StatusBadge } from '../../components/StatusBadge';
import type { LivePanelView, PanelActionKind } from './livePanel';

interface LiveRoomPanelProps {
  readonly view: LivePanelView;
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly onAction: (kind: PanelActionKind) => void;
}

/**
 * «Sala da aula»: the static badge, the status region (present from the first render, only
 * its text changes), an alert with its own button, and the panel's button in a fixed place,
 * so «Entrar na aula» keeps focus when it turns into «Entrando…».
 */
export function LiveRoomPanel({ view, headingRef, onAction }: LiveRoomPanelProps) {
  const headingId = useId();
  const noteId = useId();
  const { alert, action, badge, note } = view;
  const alertAction = alert?.action ?? null;

  return (
    <section aria-labelledby={headingId} className={view.roomOpen ? 'lg:col-span-3' : 'lg:col-span-2'}>
      <Panel className="flex h-full flex-col items-start gap-4">
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-card-title font-semibold">
          Sala da aula
        </h2>
        {badge !== null && <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
        <p role="status" className={view.statusVisible ? 'text-green-gray' : 'sr-only'}>
          {view.status}
        </p>
        {alert !== null && (
          <ErrorMessage
            onRetry={
              alertAction === null
                ? undefined
                : () => {
                    onAction(alertAction.kind);
                  }
            }
            retryLabel={alertAction?.label}
          >
            {alert.text}
          </ErrorMessage>
        )}
        {action !== null && (
          <Button
            variant={action.variant}
            aria-describedby={note === null ? undefined : noteId}
            onClick={() => {
              onAction(action.kind);
            }}
          >
            {action.label}
          </Button>
        )}
        {note !== null && (
          <p id={noteId} className="text-sm text-green-gray">
            {note}
          </p>
        )}
      </Panel>
    </section>
  );
}
