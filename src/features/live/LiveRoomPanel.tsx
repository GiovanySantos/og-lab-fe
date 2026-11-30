import { type RefObject, useId, useLayoutEffect, useRef } from 'react';

import { Button } from '../../components/Button';
import { Panel } from '../../components/Panel';
import { ErrorMessage } from '../../components/QueryStates';
import { StatusBadge } from '../../components/StatusBadge';
import type { LivePanelView, PanelActionKind } from './livePanel';
import { focusIsLost } from './useLiveRoom';

interface LiveRoomPanelProps {
  readonly view: LivePanelView;
  readonly headingRef: RefObject<HTMLHeadingElement | null>;
  readonly actionRef: RefObject<HTMLButtonElement | null>;
  readonly onAction: (kind: PanelActionKind) => void;
  /** Placement in the page's grid. */
  readonly className?: string;
}

/**
 * «Sala da aula»: the static badge, the status region (present from the first render, only
 * its text changes), an alert with its own button, and the panel's button in a fixed place,
 * so «Entrar na aula» keeps focus when it turns into «Entrando…». With the room open it
 * shrinks to one row, the h2, the badge and the status, above the room.
 */
export function LiveRoomPanel({ view, headingRef, actionRef, onAction, className = '' }: LiveRoomPanelProps) {
  const noteId = useId();
  const { alert, action, badge, note, roomOpen } = view;
  const alertAction = alert?.action ?? null;
  const hasAction = action !== null;
  const hadAction = useRef(hasAction);

  // The panel's button went away (a refusal, state 3, a class that ended…) and took focus with
  // it: focus goes to the h2, never to <body>. Opening the room is not such a case, since the
  // frame takes focus next (CR-M1, A11Y-M1).
  useLayoutEffect(() => {
    const dropped = hadAction.current && !hasAction;

    hadAction.current = hasAction;
    if (dropped && !roomOpen && focusIsLost()) {
      headingRef.current?.focus();
    }
  }, [hasAction, roomOpen, headingRef]);

  const layout = roomOpen
    ? 'flex flex-wrap items-center gap-x-4 gap-y-2 py-3'
    : 'flex flex-col items-start gap-4';

  return (
    <Panel
      as="section"
      title="Sala da aula"
      headingLevel={2}
      headingRef={headingRef}
      className={`${layout} ${className}`}
    >
      {badge !== null && <StatusBadge tone={badge.tone}>{badge.label}</StatusBadge>}
      {/* An empty or duplicated text stays for screen readers only, out of the flex gap (UX-M2). */}
      <p role="status" className={view.statusVisible && view.status !== '' ? 'text-green-gray' : 'sr-only'}>
        {view.status}
      </p>
      {alert !== null && (
        <ErrorMessage
          className="self-stretch"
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
          ref={actionRef}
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
  );
}
