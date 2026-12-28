import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { recordRequests } from '../../../test/authMocks';
import { renderRoute } from '../../../test/renderRoute';
import { useUntriagedBugCount } from './bugsApi';

function Counter() {
  const count = useUntriagedBugCount();
  return <p>{count === null ? 'sem contador' : `contador ${String(count)}`}</p>;
}

const routeTable = [{ path: '/', element: <Counter /> }];

describe('useUntriagedBugCount', () => {
  it('counts the untriaged reports for an admin', async () => {
    renderRoute('/', { session: 'admin', routeTable });
    expect(await screen.findByText('contador 2')).toBeInTheDocument();
  });

  it('is null for anyone else, who sends no request', async () => {
    const requests = recordRequests('/admin/beta/*');
    renderRoute('/', { session: 'signedIn', routeTable });
    expect(await screen.findByText('sem contador')).toBeInTheDocument();
    expect(requests).toHaveLength(0);
  });
});
