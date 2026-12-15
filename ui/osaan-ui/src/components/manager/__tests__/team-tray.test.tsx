import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders, screen, userEvent, within } from '@/test/renderWithProviders';
import type { EmployeeSearchResult } from '@/types/api';
import { TeamTray } from '../team-tray';

const person = (id: string, firstName: string, lastName: string, skills: [string, number][]): EmployeeSearchResult => ({
  id,
  firstName,
  lastName,
  email: `${id}@example.com`,
  matchedSkills: skills.map(([skillName, rating]) => ({ skillId: skillName, skillName, rating })),
});

const aleksi = person('aleksi', 'Aleksi', 'Järvinen', [['Docker', 4], ['Java', 5]]);
const emilia = person('emilia', 'Emilia', 'Salonen', [['Java', 5]]);

describe('TeamTray', () => {
  it('says the team is empty, with nothing to open', () => {
    renderWithProviders(<TeamTray team={[]} onRemove={vi.fn()} />);

    expect(screen.getByText('Tiimi on tyhjä. Lisää osaajia tuloksista.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tiimini/ })).toBeDisabled();
  });

  it('keeps the team closed until asked, and counts it', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamTray team={[aleksi, emilia]} onRemove={vi.fn()} />);

    const toggle = screen.getByRole('button', { name: /Tiimini/ });
    expect(toggle).toHaveTextContent('2');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('heading', { name: 'Aleksi Järvinen' })).not.toBeInTheDocument();

    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('heading', { name: 'Aleksi Järvinen' })).toBeInTheDocument();
  });

  it('shows one entry per person, with that person\'s skills best first', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamTray team={[aleksi, emilia]} onRemove={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Tiimini/ }));

    const entries = screen.getAllByRole('article');
    expect(entries).toHaveLength(2);
    const skills = within(entries[0]).getAllByRole('listitem').map((li) => li.textContent);
    expect(skills).toEqual(['Java', 'Docker']);
  });

  it('removes a person from the chip or from the open team, and keeps focus on the tray', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn();
    renderWithProviders(<TeamTray team={[aleksi, emilia]} onRemove={onRemove} />);

    await user.click(screen.getAllByRole('button', { name: 'Poista tiimistä: Emilia Salonen' })[0]);

    expect(onRemove).toHaveBeenCalledWith('emilia');
    expect(screen.getByRole('button', { name: /Tiimini/ })).toHaveFocus();
  });

  it('closes on Escape and gives the focus back to its button', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamTray team={[aleksi]} onRemove={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Tiimini/ }));

    await user.keyboard('{Escape}');

    expect(screen.getByRole('button', { name: /Tiimini/ })).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: /Tiimini/ })).toHaveFocus();
  });

  it('closes when the focus or a click goes to the page behind it', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <a href="#top">footer link</a>
        <TeamTray team={[aleksi]} onRemove={vi.fn()} />
      </>
    );
    const toggle = screen.getByRole('button', { name: /Tiimini/ });

    await user.click(toggle);
    await user.click(screen.getByRole('link', { name: 'footer link' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await user.click(screen.getByRole('heading', { name: 'Aleksi Järvinen' }));
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});
