import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';

import { TopBar } from './TopBar';

const unbuiltAreas = ['Início', 'Curadoria', 'Biblioteca', 'Comunidade', 'Eventos', 'Perfil'];

function renderTopBar() {
  render(
    <MemoryRouter initialEntries={['/academia']}>
      <TopBar />
    </MemoryRouter>,
  );

  return screen.getByRole('banner');
}

describe('TopBar', () => {
  it('marks Academia OG as the current page', () => {
    const banner = renderTopBar();
    const navigation = within(banner).getByRole('navigation', { name: 'Principal' });

    expect(within(navigation).getByRole('link', { name: 'Academia OG' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('shows the areas not built as text marked "Em breve", never as links or buttons', () => {
    const banner = renderTopBar();

    for (const area of unbuiltAreas) {
      expect(within(banner).getByText(area)).toBeInTheDocument();
    }
    expect(within(banner).getAllByText('Em breve')).toHaveLength(unbuiltAreas.length);
    expect(within(banner).getAllByRole('link')).toHaveLength(1);
    expect(within(banner).queryAllByRole('button')).toHaveLength(0);
  });

  it('lets the keyboard stop only on Academia OG', async () => {
    const user = userEvent.setup();
    const banner = renderTopBar();

    await user.tab();
    expect(within(banner).getByRole('link', { name: 'Academia OG' })).toHaveFocus();

    await user.tab();
    expect(document.body).toHaveFocus();
  });
});
