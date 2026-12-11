import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { expectStableLayout, layoutShape, reservedTexts } from '../test/layoutStability';
import { ReservedMessage } from './ReservedMessage';

const messages = ['Pronome salvo.', 'Não foi possível salvar agora. Tente de novo em instantes.'];

function Slot({ message }: { readonly message?: string }) {
  return (
    <section aria-label="Pronome">
      <ReservedMessage role="status" id="status" messages={[...messages, messages[0] ?? '']} message={message} messageClassName="text-sm" />
    </section>
  );
}

describe('ReservedMessage', () => {
  it('keeps one invisible copy of each possible message, outside the document’s text and the accessibility tree', () => {
    render(<Slot />);
    const region = screen.getByRole('region', { name: 'Pronome' });

    expect(reservedTexts(region)).toEqual(messages);
    expect(region.textContent).toBe('');
    for (const copy of region.querySelectorAll('[data-reserved-copy]')) {
      expect(copy).toHaveAttribute('aria-hidden', 'true');
      expect(copy).toHaveClass('invisible', 'col-start-1', 'row-start-1', 'text-sm');
    }
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows the message in a live region present from the first render, in the same cell', () => {
    const { rerender } = render(<Slot />);
    const region = screen.getByRole('region', { name: 'Pronome' });
    const status = screen.getByRole('status');
    const shape = layoutShape(region);

    rerender(<Slot message="Pronome salvo." />);

    expect(screen.getByRole('status')).toBe(status);
    expect(status).toHaveTextContent('Pronome salvo.');
    expect(status).toHaveAttribute('id', 'status');
    expect(status).toHaveClass('col-start-1', 'row-start-1');
    expect(screen.getByText('Pronome salvo.')).toHaveClass('text-sm');
    expectStableLayout(region, shape);

    rerender(<Slot message="" />);
    expect(status).toBeEmptyDOMElement();
  });

  it('is caught by the layout check when a message has no room kept', () => {
    render(<Slot message="Uma mensagem sem lugar reservado." />);

    expect(() => {
      expectStableLayout(screen.getByRole('region', { name: 'Pronome' }), layoutShape(screen.getByRole('region', { name: 'Pronome' })));
    }).toThrow(/room kept/);
  });
});
