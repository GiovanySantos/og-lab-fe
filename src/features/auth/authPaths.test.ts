import { describe, expect, it } from 'vitest';

import { apiPathPattern } from '../../lib/apiPaths';
import { sessionPaths } from './authClient';
import { changePasswordPath, loginPath, setPasswordPath } from './authPaths';

describe('the session paths and the pages of the e-mails', () => {
  it.each(Object.entries(sessionPaths))('forwards %s (%s) to og-lab-be, by the Vite proxy and the Worker', (_name, path) => {
    expect(path).toMatch(new RegExp(apiPathPattern));
  });

  it.each([loginPath, changePasswordPath, setPasswordPath])('keeps %s with the app', (path) => {
    expect(path).not.toMatch(new RegExp(apiPathPattern));
  });

  it('pins the path the e-mail templates link to (session v1, «E-mail links»)', () => {
    expect(setPasswordPath).toBe('/definir-senha');
  });
});
