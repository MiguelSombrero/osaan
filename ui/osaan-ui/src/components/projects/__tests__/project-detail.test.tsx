import { describe, expect, it, vi } from 'vitest';
import { getGetProjectMockHandler, getGetProjectMockHandler404, getGetProjectMockHandler500 } from '@/api/generated/projects/projects.msw';
import { ProjectDetail } from '@/components/projects/project-detail';
import { renderWithProviders, screen, userEvent } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

vi.mock('next/navigation', () => ({ usePathname: () => '/projects/id' }));
vi.mock('@/lib/auth/client', () => ({ authClient: { useSession: () => ({ data: null, isPending: false }) } }));

const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

describe('ProjectDetail', () => {
  it('shows the saved name, description, member and allocation', async () => {
    server.use(getGetProjectMockHandler({
      id, name: 'Projektin A', description: 'Tallennettu kuvaus', memberCount: 1,
      members: [{ employeeId: id, firstName: 'Jari', lastName: 'Mäkinen', allocation: 100 }],
    }));
    renderWithProviders(<ProjectDetail id={id} />);
    expect(await screen.findByRole('heading', { name: 'Projektin A' })).toBeVisible();
    expect(screen.getByText('Tallennettu kuvaus')).toBeVisible();
    expect(screen.getByText('Jari Mäkinen')).toBeVisible();
    expect(screen.getByText(/^100\s%$/)).toBeVisible();
  });

  it('shows the standard not-found page for a missing or inaccessible project', async () => {
    server.use(getGetProjectMockHandler404());
    renderWithProviders(<ProjectDetail id={id} />);
    expect(await screen.findByRole('heading', { name: 'Sivua ei löydy' })).toBeVisible();
  });

  it('retries a failed load and shows empty project details when the retry succeeds', async () => {
    const user = userEvent.setup();
    server.use(getGetProjectMockHandler500());
    renderWithProviders(<ProjectDetail id={id} />);
    const retry = await screen.findByRole('button', { name: 'Yritä uudelleen' });
    expect(screen.getByRole('status')).toHaveTextContent('Projektin lataus epäonnistui.');
    server.use(getGetProjectMockHandler({ id, name: 'Tyhjä projekti', memberCount: 0, members: [] }));
    await user.click(retry);
    expect(await screen.findByRole('heading', { name: 'Tyhjä projekti' })).toBeVisible();
    expect(screen.getByText('Projektilla ei ole kuvausta.')).toBeVisible();
    expect(screen.getByText('Projektissa ei ole vielä jäseniä.')).toBeVisible();
  });
});
