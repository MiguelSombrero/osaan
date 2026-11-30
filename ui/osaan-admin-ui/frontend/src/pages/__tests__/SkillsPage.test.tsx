import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen, userEvent, within } from '@/test/utils/renderWithProviders';
import { setMockSkills } from '@/test/mocks/handlers';
import SkillsPage from '../SkillsPage';

describe('SkillsPage', () => {
  it('lists a created skill: creating refetches the skill list', async () => {
    setMockSkills([{ id: '1', name: 'Java' }]);
    const user = userEvent.setup();

    renderWithProviders(<SkillsPage />);
    const table = await screen.findByRole('table');
    expect(within(table).queryByText('Kotlin')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Osaamisen nimi'), 'Kotlin');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await within(table).findByText('Kotlin')).toBeInTheDocument();
    expect(within(table).getByText('Java')).toBeInTheDocument();
  });
});
