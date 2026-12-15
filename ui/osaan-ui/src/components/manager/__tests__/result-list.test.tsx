import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent } from '@/test/renderWithProviders';
import type { EmployeeSearchResult } from '@/types/api';
import { ResultList } from '../result-list';

const person = (id: string, firstName: string, lastName: string, rating: number): EmployeeSearchResult => ({
  id,
  firstName,
  lastName,
  email: `${id}@example.com`,
  matchedSkills: [{ skillId: 'java', skillName: 'Java', rating }],
});

const results = [
  person('anna', 'Anna', 'Korhonen', 3),
  person('aleksi', 'Aleksi', 'Järvinen', 5),
  person('petri', 'Petri', 'Leinonen', 4),
  person('jari', 'Jari', 'Mäkinen', 4),
];

const names = () => screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

describe('ResultList', () => {
  it('lists the best first, and equal levels by surname', () => {
    renderWithProviders(<ResultList results={results} team={[]} onToggle={vi.fn()} />);

    expect(names()).toEqual(['Aleksi Järvinen', 'Petri Leinonen', 'Jari Mäkinen', 'Anna Korhonen']);
    expect(screen.getAllByText(/^\d$/).map((rank) => rank.textContent)).toEqual(['1', '2', '3', '4']);
  });

  it('names the person on each button and flips it for one already on the team', async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn();
    renderWithProviders(<ResultList results={results} team={[results[1]]} onToggle={onToggle} />);

    expect(screen.getByRole('button', { name: 'Poista tiimistä: Aleksi Järvinen' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Lisää tiimiin: Petri Leinonen' }));

    expect(onToggle).toHaveBeenCalledWith(results[2]);
  });

  it('tells the matched level in words', () => {
    renderWithProviders(<ResultList results={[results[1]]} team={[]} onToggle={vi.fn()} />);

    expect(screen.getByRole('img', { name: '5/5 Asiantuntija' })).toBeInTheDocument();
  });
});
