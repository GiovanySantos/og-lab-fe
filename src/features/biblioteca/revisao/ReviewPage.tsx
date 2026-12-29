import { useQueryClient } from '@tanstack/react-query';
import { useId, useState } from 'react';

import { Button } from '../../../components/Button';
import { ButtonLink } from '../../../components/ButtonLink';
import { fieldFillClasses } from '../../../components/fieldErrorClasses';
import { PageHeader } from '../../../components/PageHeader';
import { Tile, TilePlaceholder } from '../../../components/Tile';
import { isContractError } from '../../../lib/httpErrors';
import { BodyState } from '../../diarios/diaryParts';
import { DiaryIcon } from '../../diarios/diaryIcons';
import { RetryButton } from '../../parceiros/partnerParts';
import { libraryApi, libraryKeys, useReviews } from '../api/libraryApi';
import { libraryErrors, type ReviewAnswer, reviewAnswers, type ReviewCard, type Reviews } from '../api/libraryContract';
import { bibliotecaPaths } from '../bibliotecaPaths';
import { markColorClasses, markColorNames } from '../marks/markModel';
import { todayInSaoPaulo } from './reviewSchedule';
import { answerNames, cardsLabel, upcomingName, weekBars, whenBack, withGap } from './reviewView';

const goalChoices = [5, 10, 15, 20, 30, 50] as const;

const answerClasses: Readonly<Record<ReviewAnswer, string>> = {
  forgot: 'bg-alert-red/20 ring-2 ring-alert-red ring-inset',
  hard: 'bg-og-gold/20 ring-2 ring-og-gold ring-inset',
  easy: 'bg-success-green text-plant-black',
};

const failures = {
  answer: 'Não foi possível salvar sua resposta. Tente de novo.',
  goal: 'Não foi possível mudar a meta. Tente de novo.',
} as const;

/**
 * «Revisão de hoje» (the canvas «Caderno», state «revisao», approved on 2026-12-28; library v1,
 * readings 17 and 18): the marks with a hidden word that are due, one card at a time, and «Seu
 * ritmo», the reader's own goal, week and next reviews. Only the reader sees any of it.
 */
export function ReviewPage() {
  const reviews = useReviews();

  const header = (
    <>
      <title>Revisão de hoje · Biblioteca · OGLAB</title>
      <PageHeader title="Revisão de hoje" back={{ to: bibliotecaPaths.notebook, label: 'Voltar ao caderno' }} />
    </>
  );

  if (reviews.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {header}
        <div role="status">
          <span className="sr-only">Carregando a revisão…</span>
          <TilePlaceholder className="h-72" />
        </div>
      </div>
    );
  }
  if (reviews.isError) {
    const refused = isContractError(reviews.error, 403, libraryErrors.forbidden);

    return (
      <div className="flex flex-col gap-4">
        {header}
        <Tile tone="dark" label="Revisão de hoje">
          <BodyState
            role="alert"
            icon={<DiaryIcon name="alert" />}
            title={refused ? 'Seu acesso ainda não inclui marcar e revisar na Biblioteca.' : 'Não foi possível carregar a revisão.'}
            hint={refused ? 'Quando ele incluir, seus cartões aparecem aqui.' : 'Tente de novo em alguns segundos.'}
          >
            {!refused && (
              <RetryButton
                onRetry={() => {
                  void reviews.refetch();
                }}
              />
            )}
          </BodyState>
        </Tile>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 md:h-full md:min-h-0">
      {header}
      <div className="grid gap-2.5 md:min-h-0 md:flex-1 md:grid-cols-12">
        <Session due={reviews.data.due} />
        <Rhythm reviews={reviews.data} />
      </div>
    </div>
  );
}

function Session({ due }: { readonly due: readonly ReviewCard[] }) {
  const queryClient = useQueryClient();
  // The day's cards as they were when the session started, so answering does not reshuffle them.
  const [cards, setCards] = useState<readonly ReviewCard[] | null>(null);
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState('');
  const titleId = useId();
  const session = cards ?? due;
  const card = session[index];

  const answer = (choice: ReviewAnswer) => {
    if (card === undefined || pending) {
      return;
    }
    setCards(session);
    setPending(true);
    setFailure('');
    const advance = () => {
      setPending(false);
      setRevealed(false);
      setIndex((current) => current + 1);
      void queryClient.invalidateQueries({ queryKey: libraryKeys.reviews });
    };
    libraryApi.answerReview(card.mark.id, choice).then(advance, (error: unknown) => {
      if (isContractError(error, 409, libraryErrors.stale)) {
        advance();
        return;
      }
      setPending(false);
      setFailure(failures.answer);
    });
  };

  return (
    <Tile tone="dark" labelledBy={titleId} className="md:col-span-8 md:scroll-inside">
      <h2 id={titleId} className="sr-only">
        Cartões
      </h2>
      {session.length === 0 ? (
        <BodyState
          icon={<DiaryIcon name="leaf" />}
          title="Nada para revisar hoje."
          hint="Ao marcar um trecho, escolha uma palavra para esconder: ele volta aqui no dia certo."
        >
          <ButtonLink to={bibliotecaPaths.notebook} variant="secondary">
            Ir para o caderno
          </ButtonLink>
        </BodyState>
      ) : card === undefined ? (
        <BodyState icon={<DiaryIcon name="leaf" />} role="status" title="Revisão de hoje concluída." hint="Os próximos cartões voltam no dia certo.">
          <ButtonLink to={bibliotecaPaths.notebook} variant="secondary">
            Ir para o caderno
          </ButtonLink>
        </BodyState>
      ) : (
        <>
          <p className="text-sm text-green-gray">{`${String(index + 1)} de ${String(session.length)}`}</p>
          <progress value={index} max={session.length} aria-label={`${String(index)} de ${String(session.length)} cartões revisados`} className="h-2 w-full overflow-hidden rounded-full accent-success-green" />
          <CardFace key={card.mark.id} card={card} revealed={revealed} />
          {revealed ? (
            <div role="group" aria-label="Como foi lembrar?" className="grid gap-2.5 sm:grid-cols-3">
              {reviewAnswers.map((choice) => (
                <button
                  key={choice}
                  type="button"
                  onClick={() => {
                    answer(choice);
                  }}
                  className={`flex min-h-14 flex-wrap items-center justify-center gap-x-2 rounded-full px-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-og-gold ${answerClasses[choice]}`}
                >
                  {answerNames[choice]}
                  <span className="font-normal">{`· ${whenBack(card.next[choice])}`}</span>
                </button>
              ))}
            </div>
          ) : (
            <Button
              onClick={() => {
                setRevealed(true);
              }}
            >
              Mostrar a palavra
            </Button>
          )}
          <p role="alert" className="text-sm text-alert-red">
            {failure}
          </p>
        </>
      )}
    </Tile>
  );
}

function CardFace({ card, revealed }: { readonly card: ReviewCard; readonly revealed: boolean }) {
  const { mark } = card;
  const hidden = mark.hidden ?? '';
  const gap = withGap(mark.quote, hidden);

  return (
    <article aria-label="Cartão" className="flex flex-col gap-4 rounded-[1.75rem] bg-off-white p-6 text-plant-black md:p-8">
      <p className="flex flex-wrap items-center gap-2 text-sm font-bold">
        <span aria-hidden="true" className={`size-2.5 rounded-full ${markColorClasses[mark.color].dot}`} />
        {`${markColorNames[mark.color].toUpperCase()} · ${mark.textTitle} · ${mark.chapterTitle}`}
      </p>
      <p className="font-serif text-2xl leading-normal">
        {gap === null ? (
          mark.quote
        ) : (
          <>
            {gap.before}
            {revealed ? (
              <strong className="rounded-md bg-success-green/30 px-2">{hidden}</strong>
            ) : (
              <span className="inline-block min-w-20 rounded-md border-b-4 border-plant-black/60 bg-plant-black/10 px-2" role="img" aria-label="lacuna">
                {' '}
              </span>
            )}
            {gap.after}
          </>
        )}
      </p>
      {revealed && mark.note !== '' && (
        <p className="text-base">
          <strong>Sua nota:</strong> {mark.note}
        </p>
      )}
      {mark.changed && <p className="text-sm">Este trecho mudou no texto depois que você o marcou.</p>}
      <p className="mt-auto text-sm">A lacuna é a palavra que você escolheu esconder ao marcar o trecho.</p>
    </article>
  );
}

function Rhythm({ reviews }: { readonly reviews: Reviews }) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState('');
  const titleId = useId();
  const goalId = useId();
  const today = todayInSaoPaulo();
  const bars = weekBars(reviews.week);
  const top = Math.max(reviews.goal, ...bars.map((bar) => bar.cards));
  const choices = goalChoices.some((choice) => choice === reviews.goal) ? goalChoices : [...goalChoices, reviews.goal].sort((a, b) => a - b);

  const changeGoal = (value: string) => {
    setFailure('');
    libraryApi.setReviewGoal(Number(value)).then(
      () => {
        void queryClient.invalidateQueries({ queryKey: libraryKeys.reviews });
      },
      () => {
        setFailure(failures.goal);
      },
    );
  };

  return (
    <Tile tone="deep-green" labelledBy={titleId} className="md:col-span-4 md:scroll-inside">
      <h2 id={titleId} className="text-card-title font-bold">
        Seu ritmo
      </h2>
      <div className="flex flex-col gap-2">
        <label htmlFor={goalId} className="text-sm">
          Sua meta de cartões por dia
        </label>
        <select
          id={goalId}
          value={reviews.goal}
          onChange={(event) => {
            changeGoal(event.currentTarget.value);
          }}
          className={`min-h-11.5 w-full min-w-0 rounded-lg px-4 ${fieldFillClasses}`}
        >
          {choices.map((choice) => (
            <option key={choice} value={choice}>
              {cardsLabel(choice)}
            </option>
          ))}
        </select>
        <p role="alert" className="text-sm text-alert-red">
          {failure}
        </p>
      </div>
      <p className="text-xs font-bold tracking-wide text-green-gray uppercase">Esta semana</p>
      <div
        role="img"
        aria-label={`Cartões revisados por dia: ${bars.map((bar) => `${bar.name} ${String(bar.cards)}`).join(', ')}`}
        className="grid h-32 grid-cols-7 items-end gap-2"
      >
        {bars.map((bar, position) => (
          <span key={reviews.week[position]?.date ?? position} className="flex h-full flex-col items-center justify-end gap-1.5">
            <span
              className={`w-full max-w-7 rounded-md ${bar.cards >= reviews.goal ? 'bg-success-green' : bar.cards > 0 ? 'bg-green-gray' : 'bg-off-white/15'}`}
              style={{ height: `${String(Math.max(4, Math.round((bar.cards / top) * 96)))}px` }}
            />
            <span aria-hidden="true" className="text-xs text-green-gray">
              {bar.letter}
            </span>
          </span>
        ))}
      </div>
      <p className="text-xs font-bold tracking-wide text-green-gray uppercase">Próximas revisões</p>
      {reviews.upcoming.length === 0 ? (
        <p className="text-sm">Nenhum cartão nos próximos sete dias.</p>
      ) : (
        <ul className="flex flex-col gap-1.5 text-sm">
          {reviews.upcoming.map((day) => (
            <li key={day.date} className="flex justify-between rounded-2xl bg-plant-black/28 px-3 py-2.5">
              <span>{upcomingName(day.date, today)}</span>
              <strong>{cardsLabel(day.cards)}</strong>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-auto text-sm text-green-gray">Sem ranking e sem pontos: o ritmo é só seu e ninguém mais vê.</p>
    </Tile>
  );
}
