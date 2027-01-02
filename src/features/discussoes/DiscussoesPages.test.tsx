import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type DiscussionWriteScenario,
  type DiscussionsScenario,
  discussionsHandlers,
  mockDiscussionRemovals,
  resetMockDiscussions,
} from '../../mocks/discussionsHandlers';
import { errorToastText } from '../../test/errorToast';
import { renderRoute } from '../../test/renderRoute';
import { server } from '../../test/server';
import { discussionPath, discussoesPath, forumPath, topicPath } from './discussoesPaths';

const folhas = '5d1a7c3e-2b4f-4a6d-8e9f-0a1b2c3d4e51';
const leia = '1e2f3a4b-5c6d-4e7f-8a9b-0c1d2e3f4a50';
const tripes = '2f3a4b5c-6d7e-4f8a-9b0c-1d2e3f4a5b61';

function useScenarios(discussions: DiscussionsScenario, writes: DiscussionWriteScenario = 'default') {
  resetMockDiscussions(discussions);
  server.use(...discussionsHandlers({ discussions, writes }));
}

/** Below `md`. */
function usePhone() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

/** The row of the message whose text is `text`, where its actions are. */
function messageRow(text: HTMLElement): HTMLElement {
  const row = text.closest('[tabindex="-1"]');

  if (!(row instanceof HTMLElement)) {
    throw new Error('No message row');
  }
  return row;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the discussions paths', () => {
  it('encode each part', () => {
    expect(forumPath('duvidas')).toBe('/discussoes/duvidas');
    expect(topicPath('duvidas', 'pragas')).toBe('/discussoes/duvidas/pragas');
    expect(discussionPath('a b')).toBe('/discussoes/d/a%20b');
  });
});

describe('Discussões, the topics mosaic', () => {
  it('shows the forum as its topics, the start tile and the two short lists, and hides the breeders from a Novato', async () => {
    renderRoute(discussoesPath);

    const forum = await screen.findByRole('region', { name: 'Dúvidas' });
    expect(await within(forum).findByRole('link', { name: /Orgânico/ })).toHaveAttribute('href', '/discussoes/duvidas/organico');
    expect(within(forum).getAllByRole('listitem')).toHaveLength(12);
    expect(within(forum).getByRole('link', { name: 'Ver todas ›' })).toHaveAttribute('href', '/discussoes/duvidas');
    expect(screen.getByRole('region', { name: 'Tem uma dúvida?' })).toBeInTheDocument();
    const unanswered = screen.getByRole('region', { name: 'Sem resposta' });
    expect(await within(unanswered).findByRole('link', { name: /Primeiro indoor/ })).toHaveAttribute(
      'href',
      '/discussoes/d/5c6d7e8f-9a1b-4c2d-8e3f-4a5b6c7d8e94',
    );
    const busy = screen.getByRole('region', { name: 'Movimentadas agora' });
    expect(await within(busy).findByRole('link', { name: /Leia antes de perguntar/ })).toHaveTextContent('Destaque');
    expect(screen.queryByRole('link', { name: /Breeders/ })).not.toBeInTheDocument();
  });

  it('shows the breeders forum to an admin', async () => {
    renderRoute(discussoesPath, { session: 'admin' });

    const forum = await screen.findByRole('link', { name: /Breeders, chunckers e crossers/ });
    expect(forum.getAttribute('href')).toBe('/discussoes/breeders');
  });

  it('searches the forum from the start tile', async () => {
    const user = userEvent.setup();
    renderRoute(discussoesPath);

    const start = await screen.findByRole('region', { name: 'Tem uma dúvida?' });
    const search = within(start).getByRole('searchbox', { name: 'Buscar discussões' });
    await user.type(search, '   {Enter}');
    expect(screen.getByRole('region', { name: 'Tem uma dúvida?' })).toBeInTheDocument();
    await user.type(search, 'tripes{Enter}');

    expect(await screen.findByRole('heading', { level: 1, name: 'Dúvidas' })).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Buscar discussões' })).toHaveValue('tripes');
    expect(await screen.findByRole('link', { name: /Tripes no fundo das folhas/ })).toBeInTheDocument();
  });

  it('says so when the lists are empty', async () => {
    useScenarios('empty');
    renderRoute(discussoesPath);

    expect(await screen.findByText('Toda dúvida recebeu resposta.')).toBeInTheDocument();
    expect(screen.getByText('Ainda não há discussões. Comece a primeira.')).toBeInTheDocument();
  });

  it('offers to try again when the forums fail', async () => {
    useScenarios('error');
    const user = userEvent.setup();
    renderRoute(discussoesPath);

    expect(await screen.findByText('Não foi possível carregar as discussões.')).toBeInTheDocument();
    useScenarios('default');
    await user.click(screen.getByRole('button', { name: 'Tentar novamente' }));
    expect(await screen.findByRole('region', { name: 'Dúvidas' })).toBeInTheDocument();
  });

  it('opens «Nova discussão», refuses an empty form and publishes a new discussion', async () => {
    const user = userEvent.setup();
    renderRoute(discussoesPath);

    await user.click(await screen.findByRole('button', { name: 'Nova discussão' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova discussão' });
    expect(within(dialog).queryByRole('group', { name: 'Fórum' })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByText('Dê um título à discussão.')).toBeInTheDocument();

    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Vaso de 11 litros basta?');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByText('Escolha pelo menos um tema.')).toBeInTheDocument();

    const topics = within(dialog).getByRole('group', { name: /Temas/ });
    for (const name of ['Orgânico', 'Genética', 'Mineral']) {
      await user.click(within(topics).getByRole('button', { name }));
    }
    const fourth = within(topics).getByRole('button', { name: 'Pragas' });
    expect(fourth).toHaveAttribute('aria-disabled', 'true');
    await user.click(fourth);
    expect(fourth).toHaveAttribute('aria-pressed', 'false');
    await user.click(within(topics).getByRole('button', { name: 'Genética' }));
    await user.click(within(topics).getByRole('button', { name: 'Mineral' }));

    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));
    expect(await within(dialog).findByText('Escreva a mensagem.')).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox', { name: 'Mensagem' }), 'Autoflorescente, terceira semana.');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Vaso de 11 litros basta?' })).toBeInTheDocument();
    expect(await screen.findByText('Autoflorescente, terceira semana.')).toBeInTheDocument();
  });

  it('lets an admin choose the forum, which clears the topics, and closes on «Cancelar»', async () => {
    const user = userEvent.setup();
    renderRoute(discussoesPath, { session: 'admin' });

    await user.click(await screen.findByRole('button', { name: 'Nova discussão' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova discussão' });
    const forums = within(dialog).getByRole('group', { name: 'Fórum' });
    await user.click(within(forums).getByRole('button', { name: 'Breeders, chunckers e crossers' }));
    expect(within(dialog).queryByRole('group', { name: /Temas/ })).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });

  it('shows why a new discussion was refused', async () => {
    useScenarios('default', 'rate-limited');
    const user = userEvent.setup();
    renderRoute(topicPath('duvidas', 'pragas'));

    await user.click(await screen.findByRole('button', { name: 'Nova discussão' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova discussão' });
    expect(within(dialog).getByRole('button', { name: 'Pragas' })).toHaveAttribute('aria-pressed', 'true');
    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Ácaro rajado');
    await user.type(within(dialog).getByRole('textbox', { name: 'Mensagem' }), 'Teias nas pontas.');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));

    expect(await within(dialog).findByText('Muitas ações seguidas. Aguarde um minuto e tente de novo.')).toBeInTheDocument();
  });
});

describe('Discussões, a forum or a topic', () => {
  it('lists a topic with its filters and links the other topics', async () => {
    const user = userEvent.setup();
    renderRoute(topicPath('duvidas', 'deficiencias'));

    expect(await screen.findByRole('heading', { level: 1, name: 'Deficiências' })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: 'Discussões de Deficiências' });
    expect(within(list).getByRole('link', { name: /Folhas amarelando/ })).toHaveTextContent('respostas');
    const topics = screen.getByRole('navigation', { name: 'Temas' });
    expect(within(topics).getByRole('link', { name: 'Deficiências' })).toHaveAttribute('aria-current', 'page');
    expect(within(topics).getByRole('link', { name: 'Deficiências' })).toHaveAttribute('href', '/discussoes/duvidas');
    expect(within(topics).getByRole('link', { name: 'Pragas' })).toHaveAttribute('href', '/discussoes/duvidas/pragas');

    const filters = screen.getByRole('group', { name: 'Situação' });
    await user.click(within(filters).getByRole('button', { name: 'Minhas' }));
    expect(within(filters).getByRole('button', { name: 'Minhas' })).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('link', { name: /Folhas amarelando/ })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('link', { name: /Dúvida de deficiências/ })).not.toBeInTheDocument();
    });
  });

  it('says when a search finds nothing', async () => {
    const user = userEvent.setup();
    renderRoute(forumPath('duvidas'));

    await user.type(await screen.findByRole('searchbox', { name: 'Buscar discussões' }), 'xyzzy');
    expect(await screen.findByText('Nenhuma discussão encontrada para «xyzzy».')).toBeInTheDocument();
  });

  it('says so when a forum has no discussion yet', async () => {
    useScenarios('empty');
    renderRoute(forumPath('duvidas'));

    expect(await screen.findByText('Ainda não há discussões. Comece a primeira.')).toBeInTheDocument();
  });

  it('answers a forum or topic the reader cannot see as missing', async () => {
    renderRoute(forumPath('breeders'));
    expect(await screen.findByText('Este fórum não existe ou você não tem acesso a ele.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir para Discussões' })).toHaveAttribute('href', '/discussoes');
  });

  it('answers an unknown topic as missing', async () => {
    renderRoute(topicPath('duvidas', 'nada'));
    expect(await screen.findByText('Este fórum não existe ou você não tem acesso a ele.')).toBeInTheDocument();
  });

  it('shows the breeders forum, with no topics, to an admin, and links back to the others', async () => {
    renderRoute(forumPath('breeders'), { session: 'admin' });

    expect(await screen.findByRole('heading', { level: 1, name: 'Breeders, chunckers e crossers' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Temas' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dúvidas ›' })).toHaveAttribute('href', '/discussoes/duvidas');
  });

  it('offers to try again when the forums fail', async () => {
    useScenarios('error');
    renderRoute(forumPath('duvidas'));

    expect(await screen.findByText('Não foi possível carregar as discussões.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument();
  });
});

describe('Discussões, a discussion', () => {
  it('shows the feed with the opening message, a removed message and «Sobre»', async () => {
    renderRoute(discussionPath(folhas));

    expect(await screen.findByRole('heading', { level: 2, name: 'Folhas amarelando na 3ª semana de flora' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '‹ Dúvidas › Orgânico' })).toHaveAttribute('href', '/discussoes/duvidas/organico');
    const feed = screen.getByRole('region', { name: 'Mensagens' });
    expect(await within(feed).findByText(/As de baixo começaram a amarelar/)).toBeInTheDocument();
    expect(within(feed).getByText('Abertura')).toBeInTheDocument();
    expect(within(feed).getByText('Mensagem removida pela moderação.')).toBeInTheDocument();
    const about = screen.getByRole('region', { name: 'Sobre' });
    expect(within(about).getByText('@aninha')).toBeInTheDocument();
    expect(within(about).getByRole('list', { name: 'Temas' })).toHaveTextContent('Deficiências');
    expect(within(about).getByRole('button', { name: 'Fixar no Início' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('replies, marks the reply that solved it and reopens', async () => {
    const user = userEvent.setup();
    renderRoute(discussionPath(folhas));

    const box = await screen.findByRole('textbox', { name: 'Resposta' });
    await user.type(box, 'Obrigada, vou testar o chá.{Enter}');
    expect(await screen.findByText('Obrigada, vou testar o chá.')).toBeInTheDocument();
    expect(box).toHaveValue('');

    const feed = screen.getByRole('region', { name: 'Mensagens' });
    const reply = messageRow(within(feed).getByText(/Tá na semana 3 de flora/));
    await user.click(within(reply).getByRole('button', { name: 'Marcar como resposta' }));
    expect(await within(feed).findByText('Resposta')).toBeInTheDocument();
    const about = screen.getByRole('region', { name: 'Sobre' });
    expect(within(about).getByText('Resolvida')).toBeInTheDocument();

    await user.click(within(about).getByRole('button', { name: 'Reabrir' }));
    expect(await within(about).findByRole('button', { name: 'Marcar resolvida' })).toBeInTheDocument();
    await user.click(within(about).getByRole('button', { name: 'Marcar resolvida' }));
    expect(await within(about).findByRole('button', { name: 'Reabrir' })).toBeInTheDocument();
  });

  it('refuses an empty reply', async () => {
    const user = userEvent.setup();
    renderRoute(discussionPath(folhas));

    await user.click(await screen.findByRole('button', { name: 'Responder' }));
    // The composer's own line, which describes the box; the screen reader's copy in the
    // alert region follows two animation frames later, so the text alone may match twice.
    const box = screen.getByRole('textbox', { name: 'Resposta' });
    await waitFor(() => {
      expect(box).toHaveAccessibleDescription(/Escreva a mensagem\.$/);
    });
    expect(box).toHaveAttribute('aria-invalid', 'true');
  });

  it('unpins and pins the discussion', async () => {
    const user = userEvent.setup();
    renderRoute(discussionPath(folhas));

    const pin = await screen.findByRole('button', { name: 'Fixar no Início' });
    await user.click(pin);
    expect(await screen.findByText('Discussão desafixada do seu início.')).toBeInTheDocument();
    await waitFor(() => {
      expect(pin).toHaveAttribute('aria-pressed', 'false');
    });
    await user.click(pin);
    expect(await screen.findByText('Discussão fixada no seu início.')).toBeInTheDocument();
  });

  it('shows why a pin was refused', async () => {
    useScenarios('default', 'forbidden');
    const user = userEvent.setup();
    renderRoute(discussionPath(folhas));

    await user.click(await screen.findByRole('button', { name: 'Fixar no Início' }));
    await waitFor(() => {
      expect(errorToastText()).toBe('Não foi possível concluir. Sua conta não pode fazer isso em Discussões.');
    });
  });

  it('edits, deletes and reports messages', async () => {
    const user = userEvent.setup();
    renderRoute(discussionPath(folhas));

    const feed = await screen.findByRole('region', { name: 'Mensagens' });
    const opening = messageRow(await within(feed).findByText(/As de baixo começaram/));
    await user.click(within(opening).getByRole('button', { name: 'Editar' }));
    const edit = await screen.findByRole('dialog', { name: 'Editar mensagem' });
    const field = within(edit).getByRole('textbox', { name: 'Mensagem' });
    // The opening message carries a photo, so its text may be emptied (DiscussionPhotos.test.tsx).
    await user.clear(field);
    await user.type(field, 'Amarelando de baixo para cima.');
    await user.click(within(edit).getByRole('button', { name: 'Salvar' }));
    expect(await within(feed).findByText('Amarelando de baixo para cima.')).toBeInTheDocument();

    const cobalo = messageRow(within(feed).getByText(/Tá na semana 3/));
    await user.click(within(cobalo).getByRole('button', { name: 'Denunciar' }));
    const report = await screen.findByRole('dialog', { name: 'Denunciar esta mensagem?' });
    await user.click(within(report).getByRole('button', { name: 'Denunciar' }));
    expect(await screen.findByText('Denúncia enviada')).toBeInTheDocument();

    await user.type(screen.getByRole('textbox', { name: 'Resposta' }), 'Mensagem para apagar.{Enter}');
    const mine = messageRow(await within(feed).findByText('Mensagem para apagar.'));
    await user.click(within(mine).getByRole('button', { name: 'Apagar' }));
    const remove = await screen.findByRole('dialog', { name: 'Apagar esta mensagem?' });
    await user.click(within(remove).getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByText('Mensagem apagada.')).toBeInTheDocument();
    expect(within(feed).queryByText('Mensagem para apagar.')).not.toBeInTheDocument();
  });

  it('shows the lock in place of the reply box', async () => {
    renderRoute(discussionPath(leia));

    expect(await screen.findByText('Discussão trancada pela moderação.')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Resposta' })).not.toBeInTheDocument();
  });

  it('lets the author delete a discussion nobody answered, and goes back to its topic', async () => {
    const user = userEvent.setup();
    renderRoute(discussoesPath);

    await user.click(await screen.findByRole('button', { name: 'Nova discussão' }));
    const dialog = await screen.findByRole('dialog', { name: 'Nova discussão' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Título' }), 'Pergunta repetida');
    await user.click(within(dialog).getByRole('button', { name: 'Extração' }));
    await user.type(within(dialog).getByRole('textbox', { name: 'Mensagem' }), 'Já achei a resposta.');
    await user.click(within(dialog).getByRole('button', { name: 'Publicar' }));

    await user.click(await screen.findByRole('button', { name: 'Apagar discussão' }));
    const confirm = await screen.findByRole('dialog', { name: 'Apagar esta discussão?' });
    await user.click(within(confirm).getByRole('button', { name: 'Apagar' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Extração' })).toBeInTheDocument();
    expect(await screen.findByText('Discussão apagada.')).toBeInTheDocument();
  });

  it('answers an unknown discussion as missing', async () => {
    renderRoute(discussionPath('00000000-0000-4000-8000-000000000000'));

    expect(await screen.findByText('Esta discussão não existe mais ou você não tem acesso a ela.')).toBeInTheDocument();
  });

  it('offers to try again when the discussion fails', async () => {
    useScenarios('error');
    renderRoute(discussionPath(tripes));

    expect(await screen.findByText('Não foi possível carregar a discussão.')).toBeInTheDocument();
  });

  it('works on a phone, over the whole window, with «Sobre» under its bar', async () => {
    const user = userEvent.setup();
    usePhone();
    renderRoute(discussionPath(tripes));

    expect(await screen.findByRole('heading', { level: 2, name: 'Tripes no fundo das folhas, e agora?' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voltar a Dúvidas › Pragas' })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-phone-full');
    const about = screen.getByRole('button', { name: 'Dúvidas › Pragas · Sobre' });
    expect(screen.queryByRole('region', { name: 'Sobre' })).not.toBeInTheDocument();
    await user.click(about);
    expect(screen.getByRole('region', { name: 'Sobre' })).toBeVisible();
  });
});

describe('Discussões, the moderation in place', () => {
  function moderation() {
    return screen.getByRole('region', { name: 'Moderação' });
  }

  async function openAsModerator(id = folhas) {
    const view = renderRoute(discussionPath(id), { session: 'admin' });
    await screen.findByRole('region', { name: 'Moderação' });
    return view;
  }

  it('is shown to a holder of «moderate» only, with its note', async () => {
    await openAsModerator();
    expect(moderation()).toHaveTextContent('Só quem modera vê este bloco.');
    expect(within(moderation()).getAllByRole('button').map((button) => button.textContent)).toEqual([
      'Destacar no fórum',
      'Trancar discussão',
      'Mover para outro fórum',
      'Remover discussão',
    ]);
  });

  it('is not shown to a member', async () => {
    renderRoute(discussionPath(folhas));

    await screen.findByRole('region', { name: 'Sobre' });
    expect(screen.queryByRole('region', { name: 'Moderação' })).not.toBeInTheDocument();
  });

  it('features and locks the discussion, and undoes both', async () => {
    const user = userEvent.setup();
    await openAsModerator();

    await user.click(within(moderation()).getByRole('button', { name: 'Destacar no fórum' }));
    expect(await screen.findByText('Discussão destacada no fórum.')).toBeInTheDocument();
    await user.click(await within(moderation()).findByRole('button', { name: 'Remover destaque' }));
    expect(await screen.findByText('Destaque removido.')).toBeInTheDocument();

    await user.click(await within(moderation()).findByRole('button', { name: 'Trancar discussão' }));
    expect(await screen.findByText('Discussão trancada.')).toBeInTheDocument();
    // A moderator still replies in a locked discussion, so the lock shows in place of the box.
    expect(await screen.findByText('Discussão trancada pela moderação.')).toBeInTheDocument();
    await user.click(await within(moderation()).findByRole('button', { name: 'Destrancar discussão' }));
    expect(await screen.findByText('Discussão destrancada.')).toBeInTheDocument();
  });

  it('moves the discussion to another forum, its topics cleared', async () => {
    const user = userEvent.setup();
    await openAsModerator();

    await user.click(within(moderation()).getByRole('button', { name: 'Mover para outro fórum' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mover para outro fórum' });
    expect(dialog).toHaveTextContent('Os temas saem, porque cada fórum tem os seus.');
    const breeders = within(dialog).getByRole('radio', { name: 'Breeders, chunckers e crossers' });
    expect(breeders).toBeChecked();
    expect(breeders).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Mover' }));

    expect(await screen.findByText('Discussão movida para «Breeders, chunckers e crossers».')).toBeInTheDocument();
    const about = screen.getByRole('region', { name: 'Sobre' });
    expect(within(about).getByText('Breeders, chunckers e crossers')).toBeInTheDocument();
    expect(within(about).queryByRole('list', { name: 'Temas' })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a refused move in its dialog', async () => {
    useScenarios('default', 'forbidden');
    const user = userEvent.setup();
    await openAsModerator();

    await user.click(within(moderation()).getByRole('button', { name: 'Mover para outro fórum' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mover para outro fórum' });
    await user.click(within(dialog).getByRole('button', { name: 'Mover' }));
    expect(await within(dialog).findByText('Sua conta não pode fazer isso em Discussões.')).toBeInTheDocument();
  });

  it('reads the discussion again when it changed meanwhile', async () => {
    useScenarios('default', 'stale');
    const user = userEvent.setup();
    await openAsModerator();

    await user.click(within(moderation()).getByRole('button', { name: 'Trancar discussão' }));
    await waitFor(() => {
      expect(errorToastText()).toBe(
        'Não foi possível concluir. Esta discussão mudou em outra aba. Os dados foram atualizados: confira e salve de novo.',
      );
    });
  });

  it('removes the discussion with a required reason, and goes back to its topic', async () => {
    const user = userEvent.setup();
    await openAsModerator();

    await user.click(within(moderation()).getByRole('button', { name: 'Remover discussão' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover discussão?' });
    const reason = within(dialog).getByRole('textbox', { name: 'Motivo' });
    expect(reason).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Remover discussão' }));
    expect(await within(dialog).findByText('Escreva o motivo.')).toBeInTheDocument();
    expect(mockDiscussionRemovals()).toEqual([]);

    await user.type(reason, ' Duplicada. ');
    await user.click(within(dialog).getByRole('button', { name: 'Remover discussão' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Orgânico' })).toBeInTheDocument();
    expect(await screen.findByText('Discussão removida.')).toBeInTheDocument();
    expect(mockDiscussionRemovals()).toEqual([{ targetId: folhas, by: 'bruno', reason: 'Duplicada.' }]);
  });

  it('removes a reply with a reason, leaving its place in the feed', async () => {
    const user = userEvent.setup();
    await openAsModerator();

    const feed = screen.getByRole('region', { name: 'Mensagens' });
    const opening = messageRow(await within(feed).findByText(/As de baixo começaram/));
    expect(within(opening).queryByRole('button', { name: 'Remover' })).not.toBeInTheDocument();
    const reply = messageRow(within(feed).getByText(/Tá na semana 3/));
    await user.click(within(reply).getByRole('button', { name: 'Remover' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover mensagem?' });
    expect(dialog).toHaveTextContent('A mensagem de @cobalo passa a aparecer como «Mensagem removida pela moderação.» para todos.');
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Fora do tema.');
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));

    expect(await screen.findByText('Mensagem removida.')).toBeInTheDocument();
    expect(within(feed).queryByText(/Tá na semana 3/)).not.toBeInTheDocument();
    expect(within(feed).getAllByText('Mensagem removida pela moderação.')).toHaveLength(2);
  });

  it('reads the feed again when the message is already gone', async () => {
    const user = userEvent.setup();
    await openAsModerator();

    const feed = screen.getByRole('region', { name: 'Mensagens' });
    const reply = messageRow(await within(feed).findByText(/Tá na semana 3/));
    await user.click(within(reply).getByRole('button', { name: 'Remover' }));
    const dialog = await screen.findByRole('dialog', { name: 'Remover mensagem?' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Fora do tema.');
    // Another moderator removes it meanwhile.
    useScenarios('default');
    resetMockDiscussions();
    server.use(
      http.post('/discussions/:id/messages/:messageId/removal', () => HttpResponse.json({ error: 'Not found.' }, { status: 404 })),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Remover mensagem' }));
    expect(
      await within(dialog).findByText('Esta discussão não existe mais ou você não tem acesso a ela.'),
    ).toBeInTheDocument();
  });
});
