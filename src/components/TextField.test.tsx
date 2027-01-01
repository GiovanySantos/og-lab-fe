import { render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { describe, expect, it } from 'vitest';

import { TextAreaField } from './TextAreaField';
import { TextField } from './TextField';

describe('TextField', () => {
  it('ties its visible label to the input', () => {
    render(<TextField need="required" label="E-mail" name="email" type="email" />);

    const input = screen.getByRole('textbox', { name: 'E-mail' });

    expect(input).toHaveAttribute('name', 'email');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAccessibleDescription();
  });

  it('marks the input invalid and describes it with the error text', () => {
    render(<TextField need="required" label="E-mail" name="email" error="Informe seu e-mail." />);

    const input = screen.getByRole('textbox', { name: 'E-mail' });

    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('Informe seu e-mail.');
    // A filled field with no coloured border (2026-12-11): the error reads by its marked message.
    expect(input).toHaveClass('bg-off-white', 'border-transparent');
    expect(screen.getByText('Informe seu e-mail.')).toHaveClass('error-mark');
  });

  it('takes focus through its ref', () => {
    const ref = createRef<HTMLInputElement>();
    render(<TextField need="required" ref={ref} label="Senha" name="password" type="password" />);

    ref.current?.focus();

    expect(screen.getByLabelText('Senha')).toHaveFocus();
  });

  it('says whether it must be filled: «*» and aria-required, «(opcional)», or nothing, outside its name', () => {
    render(
      <>
        <TextField need="required" label="Nome" name="name" />
        <TextField need="optional" label="Cidade" name="city" />
        <TextField need="none" label="Buscar" name="search" />
        <TextField need="required" label="Senha" name="password" labelAside={<a href="#x">Esqueci</a>} />
        <TextAreaField need="optional" label="Descrição" name="description" maxLength={300} />
        <TextAreaField need="required" label="Mensagem" name="text" maxLength={300} />
      </>,
    );

    expect(screen.getByRole('textbox', { name: 'Nome' })).toHaveAttribute('aria-required', 'true');
    expect(screen.getByRole('textbox', { name: 'Cidade' })).not.toHaveAttribute('aria-required');
    expect(screen.getByRole('textbox', { name: 'Buscar' })).not.toHaveAttribute('aria-required');
    expect(screen.getByLabelText('Senha')).toHaveAttribute('aria-required', 'true');
    expect(screen.getByRole('textbox', { name: 'Descrição' })).not.toHaveAttribute('aria-required');
    expect(screen.getByRole('textbox', { name: 'Mensagem' })).toHaveAttribute('aria-required', 'true');
    expect(document.querySelectorAll('[data-field-need="required"]')).toHaveLength(3);
    expect(document.querySelectorAll('[data-field-need="optional"]')).toHaveLength(2);
    expect(screen.getAllByText('(opcional)')[0]).toHaveAttribute('aria-hidden', 'true');
  });
});
