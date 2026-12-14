import { describe, expect, it } from 'vitest';

import { routePattern } from './routePattern';

describe('routePattern', () => {
  it('gives back the `:id` its path builder escapes', () => {
    expect(routePattern((id) => `/courses/${encodeURIComponent(id)}/cover`)).toBe('/courses/:id/cover');
  });

  it('gives back every `:id` of a path that holds more than one', () => {
    expect(routePattern((id) => `/courses/${encodeURIComponent(id)}/lessons/${encodeURIComponent(id)}`)).toBe(
      '/courses/:id/lessons/:id',
    );
  });
});
