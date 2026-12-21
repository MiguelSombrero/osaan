import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen } from '@/test/renderWithProviders';
import { Modal } from '../modal';

// jsdom has no modal <dialog>
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function close() {
  this.removeAttribute('open');
  this.dispatchEvent(new Event('close'));
};

describe('Modal', () => {
  it('names the dialog by its title', () => {
    renderWithProviders(<Modal open onClose={vi.fn()} title="Vahvista ja tallenna" />);

    expect(screen.getByRole('dialog')).toHaveAccessibleName('Vahvista ja tallenna');
  });

  it('closes on a click on the backdrop and on Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    renderWithProviders(<Modal open onClose={onClose} title="Vahvista ja tallenna" />);
    const dialog = screen.getByRole('dialog');

    await user.click(dialog);
    expect(onClose).toHaveBeenCalledTimes(1);

    const escape = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
