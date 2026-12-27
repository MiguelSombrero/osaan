import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, within } from '@/test/renderWithProviders';
import type { EmployeeSearchResult } from '@/types/api';
import { ResultList } from '../result-list';

const person = (id: string, firstName: string, lastName: string, rating: number): EmployeeSearchResult => ({
  id,
  firstName,
  lastName,
  email: `${id}@example.com`,
  score: 1,
  skills: [{ skillId: 'java', skillName: 'Java', rating }],
});

const results = [
  person('anna', 'Anna', 'Korhonen', 3),
  person('aleksi', 'Aleksi', 'Järvinen', 5),
  person('petri', 'Petri', 'Leinonen', 4),
  person('jari', 'Jari', 'Mäkinen', 4),
];

const names = () =>
  screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent?.replace(/ \(avautuu uuteen välilehteen\)$/, ''));

describe('ResultList', () => {
  it('lists the people in the order the service gave, numbered from one', () => {
    renderWithProviders(<ResultList results={results} team={[]} onToggle={vi.fn()} />);

    expect(names()).toEqual(['Anna Korhonen', 'Aleksi Järvinen', 'Petri Leinonen', 'Jari Mäkinen']);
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

  it("links each name to the person's profile in a new tab, and says so", () => {
    renderWithProviders(<ResultList results={[results[1]]} team={[]} onToggle={vi.fn()} />);

    const link = screen.getByRole('link', { name: 'Aleksi Järvinen (avautuu uuteen välilehteen)' });
    expect(link).toHaveAttribute('href', '/profile/aleksi');
    expect(link).toHaveAttribute('target', '_blank');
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

  it('lists each person\'s skills as the service gave them', () => {
    const both: EmployeeSearchResult = {
      ...person('a', 'Eero', 'Äkkinen', 4),
      score: 1,
      skills: [
        { skillId: 'docker', skillName: 'Docker', rating: 2 },
        { skillId: 'java', skillName: 'Java', rating: 5 },
      ],
    };
    renderWithProviders(<ResultList results={[both]} team={[]} onToggle={vi.fn()} />);

    const skills = within(screen.getByRole('list', { name: 'Osaamiset' })).getAllByRole('listitem');
    expect(skills.map((skill) => skill.textContent)).toEqual([expect.stringContaining('Docker'), expect.stringContaining('Java')]);
  });
});
