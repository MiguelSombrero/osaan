import { describe, it, expect } from 'vitest';
import { renderWithProviders, screen, userEvent } from '@/test/utils/renderWithProviders';
import { server } from '@/test/mocks/server';
import { waitingSkillsBackedBy } from '@/test/mocks/data';
import LeftNav from '../LeftNav';
import SuggestedSkillsPage from '@/pages/SuggestedSkillsPage';

describe('LeftNav', () => {
  it('tells how many skills are waiting, and one fewer after a decision', async () => {
    server.use(
      ...waitingSkillsBackedBy([
        { source: 'USER' as const, approved: false, addedAt: '2026-12-01T10:00:00Z', id: '1', name: 'figma' },
        { source: 'USER' as const, approved: false, addedAt: '2026-12-01T10:00:00Z', id: '2', name: 'rust' },
      ])
    );
    const user = userEvent.setup();

    renderWithProviders(
      <>
        <LeftNav />
        <SuggestedSkillsPage />
      </>
    );

    expect(
      await screen.findByRole('link', { name: 'Ehdotetut osaamiset 2 odottaa' })
    ).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: 'Hyväksy figma' }));

    expect(
      await screen.findByRole('link', { name: 'Ehdotetut osaamiset 1 odottaa' })
    ).toBeInTheDocument();
  });
});
