import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { expectFocusedPageTitle } from '../test/pageTitle';
import { renderRoute } from '../test/renderRoute';

vi.mock('../features/inicio/HomePage', () => ({
  HomePage: () => {
    throw new Error('Internal detail that must stay off the screen');
  },
}));

describe('RouteErrorPage', () => {
  it('shows a page in Portuguese with the home link, never the error text, when a screen fails', async () => {
    // React reports the caught error on the console; the screen is what matters here.
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    renderRoute('/');

    // Focus lands on the h1, so the failure is announced and focus is not left on <body>.
    await expectFocusedPageTitle('Algo deu errado');
    expect(screen.getByRole('link', { name: 'Ir para o início' })).toHaveAttribute('href', '/');
    expect(screen.queryByText(/Internal detail/)).not.toBeInTheDocument();
  });
});
