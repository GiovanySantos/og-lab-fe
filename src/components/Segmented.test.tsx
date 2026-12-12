import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { Segmented } from './Segmented';

const options = [
  { value: 'all', label: 'Todos' },
  { value: 'mine', label: 'Meus diários' },
] as const;

describe('Segmented', () => {
  it('is a named group of toggle buttons, each named once, with the chosen one pressed', () => {
    render(<Segmented label="Filtro" options={options} value="mine" onChange={vi.fn()} />);

    const group = within(screen.getByRole('group', { name: 'Filtro' }));

    expect(group.getAllByRole('button')).toHaveLength(2);
    expect(group.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'false');
    expect(group.getByRole('button', { name: 'Meus diários' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('answers the value of the button clicked or pressed on the keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Segmented label="Filtro" options={options} value="mine" onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Todos' }));
    expect(onChange).toHaveBeenLastCalledWith('all');

    await user.tab();
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('mine');
    expect(onChange).toHaveBeenCalledTimes(2);
  });

  it('keeps an edge on the chosen one in forced colours, which drop its fill', () => {
    render(<Segmented label="Filtro" options={options} value="mine" onChange={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Meus diários' })).toHaveClass('forced-colors:border-[Highlight]');
    expect(screen.getByRole('button', { name: 'Todos' })).not.toHaveClass('forced-colors:border-[Highlight]');
  });
});
