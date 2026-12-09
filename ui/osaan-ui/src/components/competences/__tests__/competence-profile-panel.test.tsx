import { describe, expect, it } from 'vitest';
import { ApiError } from '@/api/fetcher';
import {
  getDeleteCompetenceMockHandler404,
  getUpdateCompetenceRatingMockHandler503,
} from '@/api/generated/competences/competences.msw';
import { server } from '@/test/mocks/server';
import { mockCompetenceProfile } from '@/test/mocks/data';
import { renderWithProviders, screen, userEvent } from '@/test/renderWithProviders';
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

describe('CompetenceProfilePanel', () => {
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

    expect(
      screen.getByText('Palvelu ei ole juuri nyt käytettävissä. Yritä hetken kuluttua uudelleen.')
    ).toBeInTheDocument();
  });
});
