import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { expectFocusedPageTitle } from '../../test/pageTitle';
import { V0App } from './V0App';

describe('V0App', () => {
  it('renders the v0 home page at the current address, with no request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    window.history.replaceState(null, '', '/');

    render(<V0App />);

    await expectFocusedPageTitle('Olá!');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
