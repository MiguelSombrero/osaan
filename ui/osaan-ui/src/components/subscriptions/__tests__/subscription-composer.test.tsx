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

  async function fillAndSubmit(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByRole('textbox', { name: 'Kun joku lisää osaamisen' }), 'Java');
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));
    await waitFor(() => expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeEnabled());
    await user.click(screen.getByRole('button', { name: /avaa vahti/i }));
  }

  it('submits with valid skill + rating and empties the form once the watch is created', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(true);
    renderWithProviders(<SubscriptionComposer onCreate={onCreate} />);

    await fillAndSubmit(user);

    expect(onCreate).toHaveBeenCalledWith({ skill: 'Java', rating: 3 });
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Kun joku lisää osaamisen' })).toHaveValue(''));
  });

  it('keeps the skill and rating when the watch could not be created', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(false);
    renderWithProviders(<SubscriptionComposer onCreate={onCreate} />);

    await fillAndSubmit(user);

    await waitFor(() => expect(onCreate).toHaveBeenCalled());
    expect(screen.getByRole('textbox', { name: 'Kun joku lisää osaamisen' })).toHaveValue('Java');
    // the rating is still chosen: "or higher" shows only with one, and the form is still valid
    expect(screen.getByText('tai korkeampi')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /avaa vahti/i })).toBeEnabled();
  });
});
