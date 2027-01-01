import { useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { ConfirmDialog } from '../../../components/ConfirmDialog';
import { MoreMenu, type MoreMenuItem } from '../../canais/MoreMenu';
import { NicknameAvatar } from '../../diarios/diaryParts';
import type { LivePerson } from './api/liveSocketContract';
import { LiveIcon } from './liveRoomIcons';
import { raisedHands, roleLabels } from './liveRoomText';
import type { LiveConnection, LiveSnapshot } from './room/liveConnection';

interface PeopleProps {
  readonly snapshot: LiveSnapshot;
  readonly connection: LiveConnection | null;
}

/** A moderator's «⋯» on a person: turn off what they send, lower their hand, take them out. */
function ModerateMenu({ person, connection }: { readonly person: LivePerson; readonly connection: LiveConnection | null }) {
  const at = `@${person.nickname}`;
  const items: MoreMenuItem[] = [
    ...(person.micOn ? [{ id: 'mic', label: `Desligar o microfone de ${at}`, run: () => connection?.stop(person.participantId, 'mic') }] : []),
    ...(person.cameraOn ? [{ id: 'camera', label: `Desligar a câmera de ${at}`, run: () => connection?.stop(person.participantId, 'camera') }] : []),
    ...(person.screenOn ? [{ id: 'screen', label: `Parar a tela de ${at}`, run: () => connection?.stop(person.participantId, 'screen') }] : []),
    ...(person.handRaisedAt === null ? [] : [{ id: 'lower', label: `Baixar a mão de ${at}`, run: () => connection?.lower(person.participantId) }]),
    { id: 'remove', label: `Tirar ${at} da sala`, danger: true, run: () => connection?.remove(person.participantId) },
  ];

  return (
    <MoreMenu
      label={`Moderar ${at}`}
      title={at}
      size="sm"
      items={items}
      note="Quem tem o microfone, a câmera ou a tela desligados pode ligar de novo. Quem sai da sala pode voltar."
    />
  );
}

function PersonRow({ snapshot, connection, person, place }: PeopleProps & { readonly person: LivePerson; readonly place?: number }) {
  const me = person.participantId === snapshot.me;
  const role = roleLabels[person.role];
  const moderating = snapshot.role !== null && snapshot.role !== 'member' && !me;

  return (
    <li className={`flex min-h-11 items-center gap-2.5 rounded-[1.375rem] py-1 pr-2 pl-1.5 ${me ? 'bg-off-white/14' : 'bg-plant-black/28'}`}>
      <NicknameAvatar nickname={person.nickname} />
      <span className="min-w-0 flex-1 truncate text-sm font-semibold">
        @{person.nickname}
        {me && ' (você)'}
      </span>
      {place === undefined ? (
        <>
          {role !== null && <span className="flex h-6.5 flex-none items-center rounded-full bg-og-gold px-2.5 text-xs font-semibold text-tile-dark">{role}</span>}
          {person.screenOn && (
            <span className="flex-none text-off-white">
              <LiveIcon name="screen" size={18} />
              <span className="sr-only">, compartilhando a tela</span>
            </span>
          )}
          <span className={`flex-none ${person.cameraOn ? 'text-off-white' : 'text-green-gray'}`}>
            <LiveIcon name={person.cameraOn ? 'camera' : 'camera-off'} size={18} />
            <span className="sr-only">{person.cameraOn ? ', câmera ligada' : ', câmera desligada'}</span>
          </span>
          <span className={`flex-none ${person.micOn ? 'text-off-white' : 'text-green-gray'}`}>
            <LiveIcon name={person.micOn ? 'mic' : 'mic-off'} size={18} />
            <span className="sr-only">{person.micOn ? ', microfone ligado' : ', mudo'}</span>
          </span>
        </>
      ) : (
        <span className="flex h-6.5 flex-none items-center gap-1 rounded-full bg-plant-black/40 px-2.5 text-xs font-semibold">
          <LiveIcon name="hand" size={13} />
          {place}º<span className="sr-only"> da fila</span>
        </span>
      )}
      {moderating && <ModerateMenu person={person} connection={connection} />}
    </li>
  );
}

const groupLabel = 'mt-1 text-xs font-bold tracking-[0.08em] text-off-white/85 uppercase';

/** «Mãos levantadas», in the order they went up, then «Na sala», with roles and what each sends. */
export function LivePeopleList({ snapshot, connection }: PeopleProps) {
  const hands = raisedHands(snapshot.people);
  const handsId = useId();
  const roomId = useId();

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 scroll-inside">
      <h3 id={handsId} className={groupLabel}>
        Mãos levantadas · {hands.length}
      </h3>
      {hands.length === 0 ? (
        <p className="text-sm text-off-white/85">Nenhuma mão levantada.</p>
      ) : (
        <ol aria-labelledby={handsId} className="flex flex-col gap-1.5">
          {hands.map((person, index) => (
            <PersonRow key={person.participantId} snapshot={snapshot} connection={connection} person={person} place={index + 1} />
          ))}
        </ol>
      )}
      <h3 id={roomId} className={groupLabel}>
        Na sala
      </h3>
      <ul aria-labelledby={roomId} className="flex flex-col gap-1.5">
        {snapshot.people.map((person) => (
          <PersonRow key={person.participantId} snapshot={snapshot} connection={connection} person={person} />
        ))}
      </ul>
    </div>
  );
}

/** «Encerrar aula», for the host and admins, behind a confirmation. */
export function EndClassButton({ connection, className = '' }: { readonly connection: LiveConnection | null; readonly className?: string }) {
  const [asking, setAsking] = useState(false);

  return (
    <>
      <Button
        variant="danger"
        className={className}
        onClick={() => {
          setAsking(true);
        }}
      >
        Encerrar aula
      </Button>
      {asking && (
        <ConfirmDialog
          title="Encerrar a aula para todos?"
          message="Todos saem da sala, e ela não abre de novo. Nada desta aula foi gravado."
          confirmLabel="Encerrar aula"
          pendingLabel="Encerrando…"
          tone="danger"
          onConfirm={() => {
            connection?.end();
            setAsking(false);
          }}
          onCancel={() => {
            setAsking(false);
          }}
        />
      )}
    </>
  );
}
