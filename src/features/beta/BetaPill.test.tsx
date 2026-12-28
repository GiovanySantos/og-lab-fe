import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { BetaPill } from './BetaPill';

describe('BetaPill', () => {
  it('opens the report, and counts the reports waiting', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const { rerender } = render(<BetaPill onOpen={onOpen} pending={0} />);

    await user.click(screen.getByRole('button', { name: 'Beta fechado: relatar problema' }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    rerender(<BetaPill onOpen={onOpen} pending={2} />);
    expect(screen.getByRole('button', { name: 'Beta fechado: relatar problema (2 aguardando envio)' })).toHaveTextContent('BETA2');
  });
});
