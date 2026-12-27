import { describe, it, expect } from 'vitest';
import {
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from '@/test/utils/renderWithProviders';
import { server } from '@/test/mocks/server';
import { http } from 'msw/http';
import { skillsBackedBy } from '@/test/mocks/data';
import SkillsPage from '../SkillsPage';

describe('SkillsPage', () => {
  it('lists a created skill: creating refetches the skill list', async () => {
    server.use(...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'Java' }]));
    const user = userEvent.setup();

    renderWithProviders(<SkillsPage />);
    const table = await screen.findByRole('table');
    expect(within(table).queryByText('Kotlin')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Hae tai lisää osaaminen'), 'Kotlin');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await within(table).findByText('Kotlin')).toBeInTheDocument();
    expect(within(table).getByText('Java')).toBeInTheDocument();
  });

  it('says in one status area, under the field, that a skill was added and then that one was deleted', async () => {
    server.use(...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'Java' }]));
    const user = userEvent.setup();

    renderWithProviders(<SkillsPage />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    // One status area, in the card of the field
    expect(
      screen.getByLabelText('Hae tai lisää osaaminen').closest('form')!.parentElement
    ).toContainElement(status);

    await user.type(screen.getByLabelText('Hae tai lisää osaaminen'), 'Kotlin');
    await user.click(screen.getByRole('button', { name: 'Lisää' }));
    await waitFor(() => expect(status).toHaveTextContent('Osaaminen “Kotlin” lisättiin.'));

    await user.click(await screen.findByRole('button', { name: 'Poista Java' }));
    await user.click(await screen.findByRole('button', { name: 'Poista “Java”' }));

    await waitFor(() =>
      expect(status).toHaveTextContent('Osaaminen “Java” poistettiin kaikilta profiileilta.')
    );
    expect(status).not.toHaveTextContent('Kotlin');
  });

  it('sends one request when the search changes on page 2', async () => {
    const requested: string[] = [];
    server.use(
      // Records and answers nothing: the list below answers
      http.get('*/v1/skills', ({ request }) => void requested.push(new URL(request.url).search)),
      ...skillsBackedBy(
        Array.from({ length: 25 }, (_, i) => ({
          source: 'ADMIN' as const, approved: true, id: String(i),
          name: `Skill ${String(i + 1).padStart(2, '0')}`,
        }))
      )
    );
    const user = userEvent.setup();
    renderWithProviders(<SkillsPage />, { initialRoute: '/skills?page=1' });
    await screen.findByText('Näytetään 21–25 / 25');
    requested.length = 0;

    await user.click(screen.getByLabelText('Hae tai lisää osaaminen'));
    await user.paste('Skill 2');

    // The search is debounced by 500 ms
    expect(await screen.findByText('Näytetään 1–6 / 6', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(requested).toEqual(['?query=Skill+2']);
  });
});
