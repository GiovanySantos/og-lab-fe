import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { adminFailureMessage } from '../gestao/api/adminErrors';
import { secondFactorApi, secondFactorKeys, useAccountSecondFactor } from './api/secondFactorApi';

interface AccountSecondFactorProps {
  readonly accountId: string;
  /** The person's name as «Gestão» › «Pessoas» shows it. */
  readonly name: string;
  /** After the removal, with the screen's status text; the person's dialog closes. */
  readonly onDone: (status: string) => void;
}

/**
 * «Verificação em duas etapas» in another admin's record (`contracts/second-factor/v1/`): how many
 * devices the account has and «Remover verificação», confirmed in its own dialog, for the person who
 * lost every device. Never rendered for the signed-in admin's own account: the server refuses it
 * (`self.json`), and the admin removes their own devices in «Perfil».
 */
export function AccountSecondFactor({ accountId, name, onDone }: AccountSecondFactorProps) {
  const titleId = useId();
  const queryClient = useQueryClient();
  const devices = useAccountSecondFactor(accountId);
  const [confirming, setConfirming] = useState(false);
  const mutation = useMutation({
    mutationFn: () => secondFactorApi.removeOfAccount(accountId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: secondFactorKeys.account(accountId) });
      onDone(`Verificação em duas etapas de ${name} removida.`);
    },
    gcTime: 0,
  });

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2">
      <h3 id={titleId} className="font-semibold">
        Verificação em duas etapas
      </h3>
      {devices.isPending && <p className="text-sm text-green-gray">Lendo os aparelhos…</p>}
      {devices.isError && (
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-sm text-green-gray">Não foi possível ler os aparelhos agora.</p>
          <Button
            variant="secondary"
            onClick={() => {
              void devices.refetch();
            }}
          >
            Tentar de novo
          </Button>
        </div>
      )}
      {devices.isSuccess &&
        (devices.data.length === 0 ? (
          <p className="text-sm text-green-gray">Desligada: nenhum aparelho cadastrado.</p>
        ) : (
          <>
            <p className="text-sm text-green-gray">
              {devices.data.length === 1
                ? 'Ligada, com 1 aparelho.'
                : `Ligada, com ${String(devices.data.length)} aparelhos.`}{' '}
              Remova só se a pessoa perdeu acesso a todos eles.
            </p>
            <div>
              <Button
                variant="danger"
                onClick={() => {
                  setConfirming(true);
                }}
              >
                Remover verificação
              </Button>
            </div>
          </>
        ))}
      {confirming && (
        <ConfirmDialog
          title={`Remover a verificação de ${name}?`}
          message={`${name} vai entrar só com a senha até ativar de novo, e a Gestão pede a ativação no próximo acesso. Antes, confirme que é mesmo essa pessoa pedindo, por um canal que vocês já usam, nunca só por e-mail. A remoção fica no registro de auditoria.`}
          confirmLabel="Remover verificação"
          pendingLabel="Removendo…"
          tone="danger"
          pending={mutation.isPending}
          error={
            mutation.isError
              ? adminFailureMessage(mutation.error, { self: 'Remova os seus aparelhos em «Perfil».' })
              : undefined
          }
          onConfirm={() => {
            mutation.mutate();
          }}
          onCancel={() => {
            setConfirming(false);
            mutation.reset();
          }}
        />
      )}
    </section>
  );
}
