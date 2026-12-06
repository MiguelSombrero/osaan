import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetProfileMockHandler } from '@/api/generated/competences/competences.msw';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import CompetencesPage from '@/app/competences/page';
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

// jsdom has no modal <dialog>
HTMLDialogElement.prototype.showModal = function showModal() {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close = function close() {
  this.removeAttribute('open');
};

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

    const profile = screen.getByRole('region', { name: 'Osaamisprofiilisi' });
    await waitFor(() => expect(requested).toHaveBeenCalled());
    expect(await within(profile).findByText('Java')).toBeInTheDocument();
  });

  // The BFF takes the user from the session cookie; the page has no id to wait for
  it('asks for the profile without waiting for the session', async () => {
    session.current = { data: null, isPending: true };

    renderWithProviders(<CompetencesPage />);

    const profile = screen.getByRole('region', { name: 'Osaamisprofiilisi' });
    expect(await within(profile).findByText('Java')).toBeInTheDocument();
    expect(requested).toHaveBeenCalledTimes(1);
  });

  // The catalogue lists 12 skills a page; the dialog cannot look a skill up in "the first 100"
  it('names a selected skill in the save dialog, however far down the catalogue it is', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    const requestedSizes: string[] = [];
    server.use(
      getGetSkillsMockHandler(({ request }) => {
        const size = new URL(request.url).searchParams.get('size') ?? '';
        requestedSizes.push(size);
        const skills = size === '100' ? [{ id: '00000000-0000-4000-8000-000000000001', name: 'Java' }] : [{ id: '00000000-0000-4000-8000-000000000150', name: 'Zig' }];
        return { skills, page: 0, size: Number(size), totalElements: skills.length, totalPages: 1, first: true, last: true };
      })
    );
    renderWithProviders(<CompetencesPage />);

    await user.click(await screen.findByRole('checkbox', { name: /Zig/ }));
    await user.click(screen.getByRole('button', { name: /3 — Osaava/ }));
    await user.click(screen.getByRole('button', { name: 'Tallenna profiili' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Zig')).toBeInTheDocument();
    expect(requestedSizes).not.toContain('100');
  });
});
