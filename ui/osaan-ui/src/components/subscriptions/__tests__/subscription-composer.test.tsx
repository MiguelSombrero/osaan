import { describe, it, expect, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test/renderWithProviders';
import { SubscriptionComposer } from '../subscription-composer';

describe('SubscriptionComposer', () => {
  it('disables submit while the form is empty', () => {
    renderWithProviders(<SubscriptionComposer onCreate={vi.fn()} />);
    expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeDisabled();
  });

  it('disables submit and says why once the skill is emptied out', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SubscriptionComposer onCreate={vi.fn()} />);
    const skillInput = screen.getByRole('textbox', { name: 'Kun joku lisää osaamisen' });
    const submit = screen.getByRole('button', { name: /avaa vahti/i });
    await user.type(skillInput, 'Java');
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));
    await waitFor(() => expect(submit).toBeEnabled());

    await user.clear(skillInput);

    expect(await screen.findByText(/anna osaamisen nimi/i)).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it('submits with valid skill + rating', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    renderWithProviders(<SubscriptionComposer onCreate={onCreate} />);

    await user.type(screen.getByRole('textbox', { name: 'Kun joku lisää osaamisen' }), 'Java');
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: /avaa vahti/i }));

    expect(onCreate).toHaveBeenCalledWith({ skill: 'Java', rating: 3 });
  });
});
