import { describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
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

  it('is a region of its own, announces its count, and names its open and shut button', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamTray team={[aleksi, emilia]} onRemove={vi.fn()} />);

    expect(screen.getByRole('region', { name: 'Tiimini' })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: /Näytä tiimi/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Näytä tiimi/ }));
    expect(screen.getByRole('button', { name: /Piilota tiimi/ })).toBeInTheDocument();
  });

  it('closes when the focus alone, or a press alone, goes to the page behind it', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <a href="#top">footer link</a>
        <p>page text</p>
        <TeamTray team={[aleksi]} onRemove={vi.fn()} />
      </>
    );
    const toggle = screen.getByRole('button', { name: /Tiimini/ });
    const link = screen.getByRole('link', { name: 'footer link' });

    await user.click(toggle);
    act(() => link.focus());
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    await user.pointer({ keys: '[MouseLeft>]', target: screen.getByText('page text') });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
  });

  it('stays open for other keys, and closes for good when the team is emptied', async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithProviders(<TeamTray team={[aleksi]} onRemove={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Tiimini/ }));

    await user.keyboard('a');
    expect(screen.getByRole('button', { name: /Tiimini/ })).toHaveAttribute('aria-expanded', 'true');

    await user.click(screen.getAllByRole('button', { name: 'Poista tiimistä: Aleksi Järvinen' })[0]);
    rerender(<TeamTray team={[aleksi]} onRemove={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Tiimini/ })).toHaveAttribute('aria-expanded', 'false');

  });

  it('puts the focus on the tray when the last person goes, on its button otherwise', async () => {
    const user = userEvent.setup();
    const { rerender } = renderWithProviders(<TeamTray team={[aleksi]} onRemove={vi.fn()} />);

    await user.click(screen.getAllByRole('button', { name: 'Poista tiimistä: Aleksi Järvinen' })[0]);
    expect(screen.getByRole('region', { name: 'Tiimini' })).toHaveFocus();

    rerender(<TeamTray team={[aleksi, emilia]} onRemove={vi.fn()} />);
    await user.click(screen.getAllByRole('button', { name: 'Poista tiimistä: Aleksi Järvinen' })[0]);
    expect(screen.getByRole('button', { name: /Tiimini/ })).toHaveFocus();
  });

  it('lists a person\'s equally rated skills by name in Finnish order', async () => {
    const user = userEvent.setup();
    const tied = person('x', 'Eero', 'Äkkinen', [['Äly', 3], ['Zen', 3]]);
    renderWithProviders(<TeamTray team={[tied]} onRemove={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: /Tiimini/ }));

    const skills = within(screen.getByRole('article')).getAllByRole('listitem').map((li) => li.textContent);
    expect(skills).toEqual(['Zen', 'Äly']);
    expect(screen.getByRole('list', { name: 'Osaamiset' })).toBeInTheDocument();
  });

  it('stays open when one person goes and others are left', async () => {
    const user = userEvent.setup();
    renderWithProviders(<TeamTray team={[aleksi, emilia]} onRemove={vi.fn()} />);
    const toggle = screen.getByRole('button', { name: /Tiimini/ });
    await user.click(toggle);

    await user.click(screen.getAllByRole('button', { name: 'Poista tiimistä: Emilia Salonen' })[0]);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
  });
});
