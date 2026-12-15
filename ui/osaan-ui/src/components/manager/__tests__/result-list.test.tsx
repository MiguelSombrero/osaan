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

  it('shows each person on the team as one, and the rest as addable', () => {
    renderWithProviders(<ResultList results={results} team={[results[0], results[1]]} onToggle={vi.fn()} />);

    expect(screen.getAllByRole('button', { name: /^Poista tiimistä/ })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /^Lisää tiimiin/ })).toHaveLength(2);
    expect(screen.getAllByText('Poista')).toHaveLength(2);
    expect(screen.getAllByText('Lisää tiimiin')).toHaveLength(2);
  });

  it('puts surnames in Finnish order, where ä comes after z', () => {
    const tied = [person('a', 'Eero', 'Äkkinen', 4), person('b', 'Olli', 'Zetterberg', 4)];
    renderWithProviders(<ResultList results={tied} team={[]} onToggle={vi.fn()} />);

    expect(names()).toEqual(['Olli Zetterberg', 'Eero Äkkinen']);
    expect(screen.getAllByRole('list', { name: 'Täsmäävät osaamiset' })).toHaveLength(2);
  });

  it('puts first names in Finnish order when the surname is the same too', () => {
    const same = [person('a', 'Äiti', 'Virtanen', 4), person('b', 'Zacharias', 'Virtanen', 4)];
    renderWithProviders(<ResultList results={same} team={[]} onToggle={vi.fn()} />);

    expect(names()).toEqual(['Zacharias Virtanen', 'Äiti Virtanen']);
  });
});
