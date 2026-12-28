import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/api/fetcher';
import {
  getDeleteCompetenceMockHandler,
  getDeleteCompetenceMockHandler404,
  getUpdateCompetenceRatingMockHandler,
  getUpdateCompetenceRatingMockHandler503,
} from '@/api/generated/competences/competences.msw';
import { server } from '@/test/mocks/server';
import { mockCompetenceProfile } from '@/test/mocks/data';
import { renderWithProviders, screen, userEvent, waitFor, within } from '@/test/renderWithProviders';
import { bestFirst, CompetenceProfilePanel } from '../competence-profile-panel';

function renderPanel() {
  renderWithProviders(
    <CompetenceProfilePanel
      profile={mockCompetenceProfile}
      isLoading={false}
      error={null}
    />
  );
}

function profileOf(...competences: [skillName: string, rating: number][]) {
  return {
    ...mockCompetenceProfile,
    competences: competences.map(([skillName, rating]) => ({ id: `id-${skillName}`, skillName, rating, approved: true })),
  };
}

const panelFor = (profile: ReturnType<typeof profileOf>) => (
  <CompetenceProfilePanel profile={profile} isLoading={false} error={null} />
);

const row = (skill: string) => screen.getAllByRole('listitem').find((item) => within(item).queryByText(skill))!;

describe('bestFirst', () => {
  it('leaves the array it is given as it was', () => {
    const competences = profileOf(['Scala', 3], ['Python', 5], ['Java', 3]).competences;
    const before = [...competences];

    expect(bestFirst(competences).map((c) => c.skillName)).toEqual(['Python', 'Java', 'Scala']);
    expect(competences).toEqual(before);
  });
});

describe('CompetenceProfilePanel', () => {
  it('names each skill and exposes its saved rating', () => {
    renderWithProviders(panelFor(profileOf(['Java', 3], ['Python', 5])));
    for (const [skill, rating] of [['Java', 'Osaava'], ['Python', 'Asiantuntija']] as const) {
      const group = screen.getByRole('group', { name: `Päivitä taso: ${skill}` });
      expect(within(group).getByRole('button', { pressed: true })).toHaveAccessibleName(rating);
      expect(screen.getByRole('button', { name: `Poista ${skill}` })).toBeVisible();
    }
  });

  it('lists the best skills first, equal ratings by name', () => {
    renderWithProviders(panelFor(profileOf(['Scala', 3], ['Python', 5], ['Java', 3])));

    expect(screen.getAllByRole('listitem').map((item) => within(item).getByText(/^(Scala|Python|Java)$/).textContent))
      .toEqual(['Python', 'Java', 'Scala']);
  });

  it('marks only the skill that waits for approval', () => {
    const profile = profileOf(['Elm', 2], ['Java', 4]);
    renderWithProviders(
      panelFor({ ...profile, competences: profile.competences.map((c) => ({ ...c, approved: c.skillName !== 'Elm' })) })
    );

    expect(row('Elm')).toHaveTextContent('Odottaa hyväksyntää');
    expect(row('Java')).not.toHaveTextContent('Odottaa');
  });

  // A row that moved at once would put another skill under the pointer, and the next click would rate it
  it('keeps a re-rated skill where it is until the pointer leaves the list', async () => {
    const user = userEvent.setup();
    const names = () => screen.getAllByRole('listitem').map((item) => within(item).getByText(/^(Java|Scala)$/).textContent);
    const { rerender } = renderWithProviders(panelFor(profileOf(['Java', 4], ['Scala', 3])));
    const expert = within(row('Scala')).getByRole('button', { name: 'Asiantuntija' });

    await user.click(expert);
    rerender(panelFor(profileOf(['Java', 4], ['Scala', 5])));
    expect(names()).toEqual(['Java', 'Scala']);

    await user.unhover(expert);
    expect(names()).toEqual(['Scala', 'Java']);
  });

  // A level painted as chosen while tabbing past it reads as saved
  it('shows and saves nothing while focus moves over the levels, until Enter', async () => {
    const user = userEvent.setup();
    const sent = vi.fn();
    server.use(
      getUpdateCompetenceRatingMockHandler(() => {
        sent();
        return { employeeId: 'employee', id: 'id-Java', skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', rating: 1 };
      })
    );
    renderWithProviders(panelFor(profileOf(['Java', 4])));

    await user.tab();
    expect(screen.getByRole('button', { name: 'Aloittelija' })).toHaveFocus();
    expect(screen.getByText('Edistynyt')).toBeInTheDocument();
    expect(screen.queryByText('Aloittelija')).not.toBeInTheDocument();
    expect(sent).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
  });

  it('names the level under the pointer, and the saved one once the pointer leaves', async () => {
    const user = userEvent.setup();
    renderWithProviders(panelFor(profileOf(['Java', 4])));
    const beginner = screen.getByRole('button', { name: 'Aloittelija' });

    await user.hover(beginner);
    expect(screen.getByText('Aloittelija')).toBeInTheDocument();

    await user.unhover(beginner);
    expect(screen.getByText('Edistynyt')).toBeInTheDocument();
  });

  // Nothing is under a pointer to be mistaken for it, and focus goes with the row
  it('moves a skill re-rated from the keyboard at once, and keeps it in sight', async () => {
    const user = userEvent.setup();
    const scrolled = vi.fn();
    // jsdom has no layout, so no scrolling
    Element.prototype.scrollIntoView = scrolled;
    const names = () => screen.getAllByRole('listitem').map((item) => within(item).getByText(/^(Java|Scala)$/).textContent);
    const { rerender } = renderWithProviders(panelFor(profileOf(['Java', 4], ['Scala', 3])));
    const expert = within(row('Scala')).getByRole('button', { name: 'Asiantuntija' });

    // Java's five levels and delete button, then Scala's fifth level
    for (let presses = 0; presses < 11; presses++) await user.tab();
    await user.keyboard('{Enter}');
    rerender(panelFor(profileOf(['Java', 4], ['Scala', 5])));

    expect(names()).toEqual(['Scala', 'Java']);
    expect(expert).toHaveFocus();
    expect(scrolled.mock.contexts).toContain(expert);
  });

  // The levels stay focusable while a change is on its way, so the guard is the panel's own
  it('shows both failed ratings in their own rows', async () => {
    const user = userEvent.setup();
    const gate = Promise.withResolvers<void>();
    server.use(getUpdateCompetenceRatingMockHandler503(async () => {
      await gate.promise;
      return { title: 'Service Unavailable', status: 503 };
    }));
    renderWithProviders(panelFor(profileOf(['Java', 4], ['Python', 3])));
    const [first, second] = screen.getAllByRole('listitem').map((item) => within(item));
    await user.click(first.getByRole('button', { name: 'Asiantuntija' }));
    await user.click(second.getByRole('button', { name: 'Asiantuntija' }));
    gate.resolve();
    expect(await first.findByRole('alert')).toBeVisible();
    expect(second.getByRole('alert')).toBeVisible();
  });

  it('sends one change while the first is being saved', async () => {
    const user = userEvent.setup();
    const sent = vi.fn();
    server.use(
      getUpdateCompetenceRatingMockHandler(async () => {
        sent();
        await new Promise((resolve) => setTimeout(resolve, 100));
        return { employeeId: 'employee', id: 'id-Java', skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2', rating: 5 };
      })
    );
    renderWithProviders(panelFor(profileOf(['Java', 4])));

    await user.click(screen.getByRole('button', { name: 'Asiantuntija' }));
    await waitFor(() => expect(sent).toHaveBeenCalled());
    await user.click(screen.getByRole('button', { name: 'Aloittelija' }));
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(sent).toHaveBeenCalledTimes(1);
  });

  // The removed row takes the focused button with it, and focus would fall to the page
  it('keeps focus in the list as rows are removed', async () => {
    const user = userEvent.setup();
    const trash = (skill: string) => screen.getByRole('button', { name: `Poista ${skill}` });
    const remove = async (skill: string) => {
      await user.click(trash(skill));
      await user.click(screen.getByRole('button', { name: 'Poista' }));
    };
    const { rerender } = renderWithProviders(panelFor(profileOf(['Java', 4], ['Scala', 3], ['Go', 2])));

    await remove('Scala');
    rerender(panelFor(profileOf(['Java', 4], ['Go', 2])));
    expect(trash('Go')).toHaveFocus();

    await remove('Go');
    rerender(panelFor(profileOf(['Java', 4])));
    expect(trash('Java')).toHaveFocus();

    await remove('Java');
    rerender(panelFor(profileOf()));
    expect(document.activeElement).toHaveTextContent('Et ole vielä tallentanut osaamisia');
    // Focused by the panel, not a stop of its own on the way through the page
    expect(document.activeElement).toHaveAttribute('tabindex', '-1');
  });

  // The button stays focusable while the removal is on its way, so the guard is the panel's own
  it('sends one removal while the first is on its way', async () => {
    const user = userEvent.setup();
    const sent = vi.fn();
    server.use(
      getDeleteCompetenceMockHandler(async () => {
        sent();
        await new Promise((resolve) => setTimeout(resolve, 100));
      })
    );
    renderWithProviders(panelFor(profileOf(['Java', 4])));

    await user.click(screen.getByRole('button', { name: 'Poista Java' }));
    await user.click(screen.getByRole('button', { name: 'Poista' }));
    await waitFor(() => expect(sent).toHaveBeenCalled());
    // The spinner is part of its name while it waits
    await user.click(screen.getByRole('button', { name: /Poista/ }));
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('returns focus to the delete button when a removal is cancelled', async () => {
    const user = userEvent.setup();
    renderWithProviders(panelFor(profileOf(['Java', 4])));

    await user.click(screen.getByRole('button', { name: 'Poista Java' }));
    await user.click(screen.getByRole('button', { name: 'Peruuta' }));

    expect(screen.getByRole('button', { name: 'Poista Java' })).toHaveFocus();
  });

  // The button is drawn only on row hover; a keyboard user must see it too
  it('shows the delete button when it has keyboard focus', () => {
    renderPanel();

    const [remove] = screen.getAllByRole('button', { name: /Poista .+/ });
    expect(remove).toHaveClass('focus-visible:opacity-100');
  });

  it('tells the user in Finnish when a competence is already gone', async () => {
    const user = userEvent.setup();
    server.use(getDeleteCompetenceMockHandler404({ title: 'Not Found', status: 404 }));
    renderPanel();

    await user.click(screen.getAllByRole('button', { name: /Poista .+/ })[0]);
    await user.click(screen.getByRole('button', { name: 'Poista' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Kohdetta ei löytynyt. Se on voitu poistaa, päivitä sivu.');
  });

  it('tells the user in Finnish when a rating could not be saved', async () => {
    const user = userEvent.setup();
    server.use(getUpdateCompetenceRatingMockHandler503({ title: 'Service Unavailable', status: 503 }));
    renderPanel();

    await user.click(screen.getAllByRole('button', { name: 'Asiantuntija' })[0]);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Palvelu ei ole juuri nyt käytettävissä. Yritä hetken kuluttua uudelleen.'
    );
  });

  it('asks the user to try again when the profile could not be loaded for now', () => {
    renderWithProviders(
      <CompetenceProfilePanel profile={undefined} isLoading={false} error={new ApiError('unavailable', 503)} />
    );

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Palvelu ei ole juuri nyt käytettävissä. Yritä hetken kuluttua uudelleen.'
    );
  });
});
