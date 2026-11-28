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

  it.each(['primary', 'secondary', 'bar'] as const)('shows the pointer, like a link, as %s', (variant) => {
    render(<Button variant={variant}>Entrar na aula</Button>);

    expect(screen.getByRole('button', { name: 'Entrar na aula' }).className).toContain('cursor-pointer');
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
