import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { SkillBrowser } from '../skill-browser';
import { renderWithProviders } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

const requested = vi.fn<(page: string | null, query: string | null) => void>();

function respondWithPages(totalPages: number) {
  server.use(
    getGetSkillsMockHandler(({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? 0);
      requested(url.searchParams.get('page'), url.searchParams.get('query'));
      return {
        skills: [{ id: `00000000-0000-4000-8000-00000000000${page}`, name: `Skill on page ${page}` }],
        page,
        size: 12,
        totalElements: totalPages,
        totalPages,
        first: page === 0,
        last: page === totalPages - 1,
      };
    })
  );
}

function renderBrowser() {
  renderWithProviders(
    <SkillBrowser selectedSkills={new Map()} onToggle={vi.fn()} onRate={vi.fn()} />
  );
}

describe('SkillBrowser', () => {
  beforeEach(() => {
    requested.mockReset();
  });

  it('pages through the skills', async () => {
    const user = userEvent.setup();
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');

    await user.click(screen.getByRole('button', { name: 'Seuraava' }));

    expect(await screen.findByText('Skill on page 1')).toBeInTheDocument();
  });

  it('keeps the page the user chose while nothing is typed', async () => {
    const user = userEvent.setup();
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');

    await user.click(screen.getByRole('button', { name: 'Seuraava' }));
    await screen.findByText('Skill on page 1');
    // longer than the search box's debounce
    await new Promise((resolve) => setTimeout(resolve, 450));

    expect(screen.getByText('Skill on page 1')).toBeInTheDocument();
  });

  it('returns to the first page when the search text changes', async () => {
    const user = userEvent.setup();
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');
    await user.click(screen.getByRole('button', { name: 'Seuraava' }));
    await screen.findByText('Skill on page 1');

    await user.type(screen.getByRole('searchbox', { name: 'Hae osaamisia…' }), 'java');

    await waitFor(() => expect(requested).toHaveBeenLastCalledWith('0', 'java'));
    expect(await screen.findByText('Skill on page 0')).toBeInTheDocument();
  });

  it('never asks for the old page with the new search text', async () => {
    const user = userEvent.setup();
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');
    await user.click(screen.getByRole('button', { name: 'Seuraava' }));
    await screen.findByText('Skill on page 1');
    requested.mockClear();

    await user.type(screen.getByRole('searchbox', { name: 'Hae osaamisia…' }), 'java');
    await screen.findByText('Skill on page 0');

    expect(requested).not.toHaveBeenCalledWith('1', 'java');
  });

  it('announces how many skills were found', async () => {
    respondWithPages(3);
    renderBrowser();

    // No count before there is one
    expect(screen.queryByText('0 osaamista')).not.toBeInTheDocument();
    expect(await screen.findByText('3 osaamista')).toHaveAttribute('role', 'status');
  });

  it('tells which skills are already yours', async () => {
    respondWithPages(1);
    renderWithProviders(
      <SkillBrowser selectedSkills={new Map()} owned={new Map([['Skill on page 0', 4]])} onToggle={vi.fn()} onRate={vi.fn()} />
    );

    expect(await screen.findByRole('checkbox', { name: 'Skill on page 0' })).toHaveAccessibleDescription(
      'Osaamisissasi: Edistynyt'
    );
    expect(screen.getByText('1 osaaminen')).toBeInTheDocument();
    expect(screen.queryByText('Napsauta valitaksesi')).not.toBeInTheDocument();
  });
});
