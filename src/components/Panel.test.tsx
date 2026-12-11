import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

import { Panel } from './Panel';
import { panelClasses } from './panelClasses';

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

  it('names a section panel by its title, which a ref makes a target of programmatic focus only', () => {
    const headingRef = createRef<HTMLHeadingElement>();

    render(
      <Panel as="section" title="Sala da aula" headingLevel={2} headingRef={headingRef}>
        <p>Carregando aula…</p>
      </Panel>,
    );

    const heading = screen.getByRole('heading', { level: 2, name: 'Sala da aula' });

    expect(screen.getByRole('region', { name: 'Sala da aula' })).toBeInTheDocument();
    expect(headingRef.current).toBe(heading);
    expect(heading).toHaveAttribute('tabindex', '-1');
  });

  it('leaves the title out of the tab order without a ref, and takes a given id', () => {
    render(
      <Panel as="article" title="Conversa com especialistas" headingId="card-title">
        <a href="/x" aria-describedby="card-title">
          Ver aula ao vivo
        </a>
      </Panel>,
    );

    const heading = screen.getByRole('heading', { name: 'Conversa com especialistas' });

    expect(heading).not.toHaveAttribute('tabindex');
    expect(heading).toHaveAttribute('id', 'card-title');
    expect(screen.getByRole('link', { name: 'Ver aula ao vivo' })).toHaveAccessibleDescription(
      'Conversa com especialistas',
    );
  });

  it('shares its surface, without the padding, through panelClasses', () => {
    render(
      <Panel tone="alert">
        <p>Mensagem</p>
      </Panel>,
    );

    const panel = screen.getByText('Mensagem').parentElement;

    // Filled, with no border of another colour (2026-12-11).
    expect(panelClasses('alert')).toBe('rounded-xl border border-transparent text-off-white bg-alert-surface');
    expect(panel?.className).toContain(panelClasses('alert'));
    expect(panel?.className).toContain('p-6');
    expect(panelClasses()).not.toContain('p-6');
  });
});
