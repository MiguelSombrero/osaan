import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/fetcher';
import {
  getDeleteCompetenceMockHandler404,
  getUpdateCompetenceRatingMockHandler503,
} from '@/api/generated/competences/competences.msw';
import { server } from '@/test/mocks/server';
import { mockCompetenceProfile } from '@/test/mocks/data';
import { renderWithProviders, screen, userEvent, within } from '@/test/renderWithProviders';
import { CompetenceProfilePanel } from '../competence-profile-panel';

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
    competences: competences.map(([skillName, rating]) => ({ id: `id-${skillName}`, skillName, rating })),
  };
}

const panelFor = (profile: ReturnType<typeof profileOf>) => (
  <CompetenceProfilePanel profile={profile} isLoading={false} error={null} />
);

const row = (skill: string) => screen.getAllByRole('listitem').find((item) => within(item).queryByText(skill))!;

describe('CompetenceProfilePanel', () => {
  it('lists the best skills first, equal ratings by name', () => {
    renderWithProviders(panelFor(profileOf(['Scala', 3], ['Python', 5], ['Java', 3])));

    expect(screen.getAllByRole('listitem').map((item) => within(item).getByText(/^(Scala|Python|Java)$/).textContent))
      .toEqual(['Python', 'Java', 'Scala']);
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

  it('names a level that has keyboard focus, as it does one under the pointer', async () => {
    const user = userEvent.setup();
    renderWithProviders(panelFor(profileOf(['Java', 4])));

    await user.tab();

    expect(screen.getByRole('button', { name: 'Aloittelija' })).toHaveFocus();
    expect(screen.getByText('Aloittelija')).toBeInTheDocument();
  });

  // The button is drawn only on row hover; a keyboard user must see it too
  it('shows the delete button when it has keyboard focus', () => {
    renderPanel();

    const [remove] = screen.getAllByRole('button', { name: 'Poista osaaminen' });
    expect(remove).toHaveClass('focus-visible:opacity-100');
  });

  it('tells the user in Finnish when a competence is already gone', async () => {
    const user = userEvent.setup();
    server.use(getDeleteCompetenceMockHandler404({ title: 'Not Found', status: 404 }));
    renderPanel();

    await user.click(screen.getAllByRole('button', { name: 'Poista osaaminen' })[0]);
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
