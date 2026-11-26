import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Panel } from './Panel';

describe('Panel', () => {
  it('names an article panel by its title, at the heading level asked for', () => {
    render(
      <Panel as="article" title="Introdução" headingLevel={4} eyebrow="Aula 1">
        <p>Concluída</p>
      </Panel>,
    );

    expect(screen.getByRole('heading', { level: 4, name: 'Aula 1: Introdução' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Aula 1: Introdução' })).toBeInTheDocument();
  });

  it('renders a plain container, with no heading, when it has no title', () => {
    render(
      <Panel tone="alert">
        <p>Mensagem</p>
      </Panel>,
    );

    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.getByText('Mensagem')).toBeInTheDocument();
  });
});
