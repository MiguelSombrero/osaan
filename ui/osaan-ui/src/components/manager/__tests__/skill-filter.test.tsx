import { describe, it, expect, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, waitFor } from '@/test/renderWithProviders';
import { SkillFilter } from '../skill-filter';

describe('SkillFilter', () => {
  it('disables submit while the form is empty', () => {
    renderWithProviders(<SkillFilter onSearch={vi.fn()} />);
    expect(screen.getByRole('button', { name: /hae työntekijöitä/i })).toBeDisabled();
  });

  it('disables submit and says why once the skill is emptied out', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SkillFilter onSearch={vi.fn()} />);
    const skillInput = screen.getByRole('searchbox', { name: 'Osaamiset' });
    const submit = screen.getByRole('button', { name: /hae työntekijöitä/i });
    await user.type(skillInput, 'Java');
    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));
    await waitFor(() => expect(submit).toBeEnabled());

    await user.clear(skillInput);

    expect(await screen.findByText(/anna osaamisen nimi/i)).toBeInTheDocument();
    expect(submit).toBeDisabled();
  });

  it('submits with a valid skill name and rating', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    renderWithProviders(<SkillFilter onSearch={onSearch} />);

    const skillInput = screen.getByRole('searchbox', { name: 'Osaamiset' });
    await user.type(skillInput, 'Java');

    await user.click(screen.getByRole('button', { name: /3 — Osaava/i }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /hae työntekijöitä/i })).toBeEnabled();
    });

    await user.click(screen.getByRole('button', { name: /hae työntekijöitä/i }));

    expect(onSearch).toHaveBeenCalledWith({ skillName: 'Java', minRating: 3 });
  });
});
