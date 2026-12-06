import { screen, waitFor } from '@testing-library/react';
import { expect } from 'vitest';

/**
 * Finds the page's h1 by its name and waits until it has focus. PageTitle focuses the h1 in an
 * effect after it appears, which a loaded machine (CI) may run a moment later, so checking
 * focus right when the h1 is found fails now and then.
 */
export async function expectFocusedPageTitle(name: string): Promise<HTMLElement> {
  const title = await screen.findByRole('heading', { level: 1, name });

  await waitFor(() => {
    expect(title).toHaveFocus();
  });
  return title;
}
