import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button';

describe('Button', () => {
  it('is a plain button that runs its action', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Continuar curso</Button>);

    const button = screen.getByRole('button', { name: 'Continuar curso' });
    await user.click(button);

    expect(button).toHaveAttribute('type', 'button');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it.each(['primary', 'secondary', 'bar', 'danger'] as const)('shows the pointer, like a link, as %s', (variant) => {
    render(<Button variant={variant}>Entrar na aula</Button>);

    expect(screen.getByRole('button', { name: 'Entrar na aula' }).className).toContain('cursor-pointer');
  });

  it('draws danger in alert red, outline and label, inverting to an alert-red fill on hover and press', () => {
    render(<Button variant="danger">Excluir</Button>);

    const classes = screen.getByRole('button', { name: 'Excluir' }).classList;

    // An outline, not a fill alone, so forced colours keep the edge; the label carries the meaning.
    expect([...classes]).toEqual(
      expect.arrayContaining([
        'border',
        'border-alert-red',
        'bg-plant-black',
        'text-alert-red',
        'hover:bg-alert-red',
        'hover:text-plant-black',
        'active:bg-alert-red',
        'active:text-plant-black',
      ]),
    );
  });

  it('is disabled, with no hover or pointer cue, when unavailable', () => {
    render(
      <Button variant="secondary" unavailable>
        Ver detalhes
      </Button>,
    );

    const button = screen.getByRole('button', { name: 'Ver detalhes' });

    expect(button).toBeDisabled();
    expect(button.className).not.toMatch(/hover:|cursor-pointer/);
  });
});
