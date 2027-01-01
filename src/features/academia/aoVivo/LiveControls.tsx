import { type ReactNode, useEffect } from 'react';

import { type LiveIconName, LiveIcon } from './liveRoomIcons';
import type { LiveConnection, LiveSnapshot } from './room/liveConnection';

interface ControlsProps {
  readonly snapshot: LiveSnapshot;
  readonly connection: LiveConnection | null;
  /** From `md`: a row of pills; below, the microphone over a bar of four buttons. */
  readonly wide: boolean;
  readonly canShareScreen: boolean;
  readonly onLeave: () => void;
  /** «Encerrar aula», for the host and admins, at the row's end. */
  readonly endSlot?: ReactNode;
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
}

/** A toggle or an action of the room: a 44 px pill from `md`, a 56 px icon-over-name button on the phone's bar. */
function Control({
  icon,
  label,
  pressed,
  disabled = false,
  wide,
  onClick,
}: {
  readonly icon: LiveIconName;
  readonly label: string;
  readonly pressed?: boolean;
  readonly disabled?: boolean;
  readonly wide: boolean;
  readonly onClick: () => void;
}) {
  const look = disabled
    ? 'cursor-not-allowed border-dashed border-green-gray text-green-gray'
    : `cursor-pointer border-transparent text-off-white ${pressed === true ? 'bg-off-white/30 hover:bg-off-white/35' : 'bg-off-white/12 hover:bg-off-white/20'}`;

  return (
    <button
      type="button"
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className={`border ${look} ${
        wide
          ? 'inline-flex min-h-11 flex-none items-center justify-center gap-2 rounded-[1.375rem] px-4.5 text-[0.9375rem] font-semibold whitespace-nowrap'
          : 'flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[1.375rem] text-[0.6875rem] font-semibold'
      }`}
    >
      <LiveIcon name={icon} size={20} />
      {label}
    </button>
  );
}

/**
 * The room's controls (the approved canvas, «Sala» and «CelSala»): the microphone in its state's
 * colour, the camera, the screen, the raised hand and «Sair da sala». The M key turns the
 * microphone on and off while focus is not in a text field.
 */
export function LiveControls({ snapshot, connection, wide, canShareScreen, onLeave, endSlot }: ControlsProps) {
  const { local, denied, me, people } = snapshot;
  const handUp = people.some((person) => person.participantId === me && person.handRaisedAt !== null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'm' || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) {
        return;
      }
      event.preventDefault();
      void connection?.setMic(!local.mic);
    };

    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [connection, local.mic]);

  const micLabel = denied.mic
    ? 'Microfone bloqueado'
    : local.mic
      ? 'Microfone ligado · Silenciar'
      : `Você está mudo · ${wide ? 'Falar' : 'Toque para falar'}`;
  const mic = (
    <button
      type="button"
      aria-pressed={local.mic}
      disabled={denied.mic}
      onClick={() => {
        void connection?.setMic(!local.mic);
      }}
      className={`inline-flex items-center justify-center gap-2 rounded-[1.375rem] border px-4.5 text-[0.9375rem] font-semibold whitespace-nowrap ${
        wide ? 'min-h-11 flex-none' : 'min-h-13 w-full'
      } ${
        denied.mic
          ? 'cursor-not-allowed border-dashed border-green-gray text-green-gray'
          : local.mic
            ? 'cursor-pointer border-transparent bg-success-green text-plant-black hover:bg-botanical-green'
            : 'cursor-pointer border-transparent bg-alert-red text-plant-black hover:bg-alert-surface hover:text-off-white'
      }`}
    >
      <LiveIcon name={local.mic ? 'mic' : 'mic-off'} />
      {micLabel}
    </button>
  );
  const camera = (
    <Control
      icon={local.camera ? 'camera' : 'camera-off'}
      label="Câmera"
      pressed={local.camera}
      disabled={denied.camera}
      wide={wide}
      onClick={() => {
        void connection?.setCamera(!local.camera);
      }}
    />
  );
  const screen = (
    <Control
      icon="screen"
      label="Tela"
      pressed={local.screen}
      disabled={!canShareScreen}
      wide={wide}
      onClick={() => {
        void connection?.setScreen(!local.screen);
      }}
    />
  );
  const hand = (
    <Control
      icon="hand"
      label={wide ? 'Levantar a mão' : 'Mão'}
      pressed={handUp}
      wide={wide}
      onClick={() => {
        connection?.raiseHand(!handUp);
      }}
    />
  );
  const leave = <Control icon="leave" label={wide ? 'Sair da sala' : 'Sair'} wide={wide} onClick={onLeave} />;
  const blocked = [denied.mic && 'o microfone', denied.camera && 'a câmera'].filter((each) => each !== false);
  const notice =
    blocked.length === 0 ? null : (
      <p role="alert" className="text-sm">
        O navegador não liberou {blocked.join(' nem ')}. Libere nas configurações do site para usar.
      </p>
    );

  if (wide) {
    return (
      <div className="flex flex-none flex-col gap-2">
        {notice}
        <div className="flex flex-wrap items-center gap-2">
          {mic}
          {camera}
          {screen}
          {hand}
          <span className="flex-1" />
          {endSlot}
          {leave}
        </div>
      </div>
    );
  }
  return (
    <div className="flex flex-none flex-col gap-2">
      {notice}
      {mic}
      <div className="flex gap-2">
        {camera}
        {screen}
        {hand}
        {leave}
      </div>
    </div>
  );
}
