import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetProfileMockHandler } from '@/api/generated/competences/competences.msw';
import CompetencesPage from '@/app/competences/page';
import i18n from '@/i18n';
import { renderWithProviders } from '@/test/renderWithProviders';
import { mockCompetenceProfile } from '@/test/mocks/data';
import { server } from '@/test/mocks/server';

const session = vi.hoisted(() => ({
  current: { data: null as unknown, isPending: false },
}));

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => session.current,
    signIn: { social: vi.fn() },
    signOut: vi.fn(),
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/competences',
}));

describe('CompetencesPage', () => {
  const requested = vi.fn();

  beforeEach(() => {
    requested.mockReset();
    server.use(
      getGetProfileMockHandler(() => {
        requested();
        return mockCompetenceProfile;
      })
    );
  });

  // A local run with sign-in off: the services decide whose profile it is
  it('loads the profile when nobody is signed in', async () => {
    session.current = { data: null, isPending: false };

    renderWithProviders(<CompetencesPage />);

    const profile = screen.getByRole('region', { name: i18n.t('yourProfile') });
    await waitFor(() => expect(requested).toHaveBeenCalled());
    expect(await within(profile).findByText('Java')).toBeInTheDocument();
  });

  it('waits for the session before asking for a profile', async () => {
    session.current = { data: null, isPending: true };

    renderWithProviders(<CompetencesPage />);
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(requested).not.toHaveBeenCalled();
  });
});
