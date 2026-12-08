import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen, userEvent, within } from '@/test/utils/renderWithProviders';
import { server } from '@/test/mocks/server';
import { http } from 'msw/http';
import { skillsBackedBy } from '@/test/mocks/data';
import SkillsPage from '../SkillsPage';

describe('SkillsPage', () => {
  it('lists a created skill: creating refetches the skill list', async () => {
    server.use(...skillsBackedBy([{ id: '1', name: 'Java' }]));
    const user = userEvent.setup();

    renderWithProviders(<SkillsPage />);
    const table = await screen.findByRole('table');
    expect(within(table).queryByText('Kotlin')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Osaamisen nimi'), 'Kotlin');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await within(table).findByText('Kotlin')).toBeInTheDocument();
    expect(within(table).getByText('Java')).toBeInTheDocument();
  });

  it('sends one request when the search changes on page 2', async () => {
    const requested: string[] = [];
    server.use(
      // Records and answers nothing: the list below answers
      http.get('*/v1/skills', ({ request }) => void requested.push(new URL(request.url).search)),
      ...skillsBackedBy(
        Array.from({ length: 25 }, (_, i) => ({
          id: String(i),
          name: `Skill ${String(i + 1).padStart(2, '0')}`,
        }))
      )
    );
    const user = userEvent.setup();
    renderWithProviders(<SkillsPage />, { initialRoute: '/skills?page=1' });
    await screen.findByText('21–25 of 25');
    requested.length = 0;

    await user.click(screen.getByLabelText('Osaamisen nimi'));
    await user.paste('Skill 2');

    // The search is debounced by 500 ms
    expect(await screen.findByText('1–6 of 6', {}, { timeout: 2000 })).toBeInTheDocument();
    expect(requested).toEqual(['?query=Skill+2']);
  });
});
