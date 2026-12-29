import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { describe, expect, it } from 'vitest';

import forbidden from '../../../../contracts/library/v1/forbidden.json';
import reviewAnswered from '../../../../contracts/library/v1/review.answered.json';
import reviewsDefault from '../../../../contracts/library/v1/reviews.default.json';
import reviewsEmpty from '../../../../contracts/library/v1/reviews.empty.json';
import stale from '../../../../contracts/library/v1/stale.json';
import unavailable from '../../../../contracts/library/v1/unavailable.json';
import { expectFocusedPageTitle } from '../../../test/pageTitle';
import { renderRoute } from '../../../test/renderRoute';
import { server } from '../../../test/server';
import { libraryPaths } from '../api/libraryPaths';

const [first, second] = reviewsDefault.body.due;

function serve({ answer = { status: 200, body: reviewAnswered.body }, goalStatus = 204 }: { answer?: { status: number; body: JsonBodyType }; goalStatus?: number } = {}) {
  const sent: { path: string; body: unknown }[] = [];

  server.use(
    http.get(libraryPaths.reviews, () => HttpResponse.json(reviewsDefault.body)),
    http.post('/library/reviews/:markId', async ({ request }) => {
      sent.push({ path: new URL(request.url).pathname, body: await request.json() });
      return HttpResponse.json(answer.body, { status: answer.status });
    }),
    http.put(libraryPaths.reviewGoal, async ({ request }) => {
      sent.push({ path: libraryPaths.reviewGoal, body: await request.json() });
      return goalStatus === 204 ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(unavailable.body, { status: goalStatus });
    }),
  );
  return sent;
}

describe('«Revisão de hoje» (library v1, readings 17 and 18)', () => {
  it('shows each card with its gap, reveals the word and the note, and answers', async () => {
    const user = userEvent.setup();
    const sent = serve();

    renderRoute('/biblioteca/caderno/revisao');
    await expectFocusedPageTitle('Revisão de hoje');
    expect(document.title).toBe('Revisão de hoje · Biblioteca · OGLAB');

    const card = await screen.findByRole('article', { name: 'Cartão' });

    expect(screen.getByText('1 de 2')).toBeInTheDocument();
    expect(within(card).getByText('DÚVIDA · Solo vivo na prática · Por que solo vivo')).toBeInTheDocument();
    expect(within(card).getByRole('img', { name: 'lacuna' })).toBeInTheDocument();
    expect(within(card).queryByText('adubo')).not.toBeInTheDocument();
    expect(within(card).queryByText(/Sua nota/)).not.toBeInTheDocument();
    expect(within(card).getByText('Este trecho mudou no texto depois que você o marcou.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Como foi lembrar?' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Mostrar a palavra' }));
    expect(within(card).getByText('adubo').tagName).toBe('STRONG');
    expect(within(card).getByText(first?.mark.note ?? '')).toBeInTheDocument();

    const answers = screen.getByRole('group', { name: 'Como foi lembrar?' });

    expect(within(answers).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Não lembrei· volta amanhã',
      'Com esforço· em 3 dias',
      'Lembrei fácil· em 1 semana',
    ]);
    await user.click(within(answers).getByRole('button', { name: /Com esforço/ }));
    expect(await screen.findByText('2 de 2')).toBeInTheDocument();
    expect(sent).toEqual([{ path: libraryPaths.review(first?.mark.id ?? ''), body: { answer: 'hard' } }]);

    await user.click(screen.getByRole('button', { name: 'Mostrar a palavra' }));
    expect(screen.getByText('organismo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Lembrei fácil/ }));
    expect(await screen.findByText('Revisão de hoje concluída.')).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({ path: libraryPaths.review(second?.mark.id ?? ''), body: { answer: 'easy' } });
    expect(screen.getByRole('link', { name: 'Ir para o caderno' })).toHaveAttribute('href', '/biblioteca/caderno');
  });

  it('moves on from a card answered elsewhere, and says when an answer fails', async () => {
    const user = userEvent.setup();

    serve({ answer: { status: 409, body: stale.body } });
    renderRoute('/biblioteca/caderno/revisao');
    await user.click(await screen.findByRole('button', { name: 'Mostrar a palavra' }));
    await user.click(screen.getByRole('button', { name: /Não lembrei/ }));
    expect(await screen.findByText('2 de 2')).toBeInTheDocument();

    serve({ answer: { status: 503, body: unavailable.body } });
    await user.click(screen.getByRole('button', { name: 'Mostrar a palavra' }));
    await user.click(screen.getByRole('button', { name: /Não lembrei/ }));
    expect(await screen.findByText('Não foi possível salvar sua resposta. Tente de novo.')).toBeInTheDocument();
    expect(screen.getByText('2 de 2')).toBeInTheDocument();
  });

  it('shows «Seu ritmo»: the goal, which can change, the week and the next reviews', async () => {
    const user = userEvent.setup();
    const sent = serve();

    renderRoute('/biblioteca/caderno/revisao');

    const rhythm = await screen.findByRole('region', { name: 'Seu ritmo' });
    const goal = within(rhythm).getByRole('combobox', { name: 'Sua meta de cartões por dia' });

    expect(goal).toHaveValue('10');
    expect(within(rhythm).getByRole('img', { name: /^Cartões revisados por dia: segunda 12, terça 4, quarta 0/ })).toBeInTheDocument();
    expect(within(rhythm).getAllByRole('listitem').map((item) => item.textContent)).toEqual([expect.stringMatching(/1 cartão$/), expect.stringMatching(/3 cartões$/)]);
    expect(within(rhythm).getByText('Sem ranking e sem pontos: o ritmo é só seu e ninguém mais vê.')).toBeInTheDocument();

    await user.selectOptions(goal, '20');
    await waitFor(() => {
      expect(sent).toEqual([{ path: libraryPaths.reviewGoal, body: { cardsPerDay: 20 } }]);
    });

    serve({ goalStatus: 503 });
    await user.selectOptions(goal, '5');
    expect(await within(rhythm).findByText('Não foi possível mudar a meta. Tente de novo.')).toBeInTheDocument();
  });

  it('keeps a goal outside the choices, and tells an empty day and an empty week ahead', async () => {
    server.use(http.get(libraryPaths.reviews, () => HttpResponse.json({ ...reviewsEmpty.body, goal: 12 })));
    renderRoute('/biblioteca/caderno/revisao');
    expect(await screen.findByText('Nada para revisar hoje.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para o caderno' })).toHaveAttribute('href', '/biblioteca/caderno');
    expect(screen.getByRole('combobox', { name: 'Sua meta de cartões por dia' })).toHaveValue('12');
    expect(screen.getByText('Nenhum cartão nos próximos sete dias.')).toBeInTheDocument();
  });

  it('tells a reader who may not mark, with nothing to try again', async () => {
    server.use(http.get(libraryPaths.reviews, () => HttpResponse.json(forbidden.body, { status: 403 })));
    renderRoute('/biblioteca/caderno/revisao');
    expect(await screen.findByText('Seu acesso ainda não inclui marcar e revisar na Biblioteca.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tentar novamente' })).not.toBeInTheDocument();
  });

  it('offers a retry when the reviews do not load', async () => {
    const user = userEvent.setup();
    let calls = 0;

    server.use(
      http.get(libraryPaths.reviews, () => {
        calls += 1;
        return calls === 1 ? HttpResponse.json(unavailable.body, { status: 503 }) : HttpResponse.json(reviewsEmpty.body);
      }),
    );
    renderRoute('/biblioteca/caderno/revisao');
    expect(await screen.findByText('Não foi possível carregar a revisão.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByText('Nada para revisar hoje.')).toBeInTheDocument();
  });
});
