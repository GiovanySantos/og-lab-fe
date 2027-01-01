import type { RouteObject } from 'react-router';
import { describe, expect, it } from 'vitest';

import { betaHost, routesForHost } from './academiaPreview';

const published: RouteObject[] = [{ path: '/' }];
const withAcademia: RouteObject[] = [{ path: '/' }, { path: '/academia' }];

describe('routesForHost', () => {
  it('routes the Academia on the beta host only', () => {
    expect(routesForHost(betaHost, published, withAcademia)).toBe(withAcademia);
  });

  it.each([['oglab.app.br'], ['www.oglab.app.br'], ['127.0.0.1'], ['localhost'], ['beta.oglab.app.br.example']])(
    'keeps the published app on %s',
    (hostname) => {
      expect(routesForHost(hostname, published, withAcademia)).toBe(published);
    },
  );
});
