import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { SelectField } from './SelectField';

describe('SelectField', () => {
  it('is a list tied to its visible label, sent with the form by its name', async () => {
    const user = userEvent.setup();
    render(
      <form aria-label="Aula">
        <SelectField label="Duração" name="minutes" defaultValue="60">
          <option value="30">30 min</option>
          <option value="60">1 h</option>
        </SelectField>
      </form>,
    );
    const field = screen.getByRole('combobox', { name: 'Duração' });
    expect(field).toHaveValue('60');

    await user.selectOptions(field, '30 min');

    const form = screen.getByRole<HTMLFormElement>('form', { name: 'Aula' });
    expect(new FormData(form).get('minutes')).toBe('30');
  });
});
