import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { Modal } from '../modal';

// jsdom has no modal <dialog>
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function close() {
  this.removeAttribute('open');
};

describe('Modal', () => {
  it('names the dialog by its title', () => {
    renderWithProviders(<Modal open onClose={vi.fn()} title="Vahvista ja tallenna" />);

    expect(screen.getByRole('dialog')).toHaveAccessibleName('Vahvista ja tallenna');
  });
});
