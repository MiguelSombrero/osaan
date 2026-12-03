import { screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getGetSkillsMockHandler } from '@/api/generated/skills/skills.msw';
import { SkillBrowser } from '../skill-browser';
import i18n from '@/i18n';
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
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');

    await userEvent.click(screen.getByRole('button', { name: i18n.t('next') }));

    expect(await screen.findByText('Skill on page 1')).toBeInTheDocument();
  });

  it('keeps the page the user chose while nothing is typed', async () => {
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');

    await userEvent.click(screen.getByRole('button', { name: i18n.t('next') }));
    await screen.findByText('Skill on page 1');
    // longer than the search box's debounce
    await new Promise((resolve) => setTimeout(resolve, 450));

    expect(screen.getByText('Skill on page 1')).toBeInTheDocument();
  });

  it('returns to the first page when the search text changes', async () => {
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');
    await userEvent.click(screen.getByRole('button', { name: i18n.t('next') }));
    await screen.findByText('Skill on page 1');

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'java' } });

    await waitFor(() => expect(requested).toHaveBeenLastCalledWith('0', 'java'));
    expect(await screen.findByText('Skill on page 0')).toBeInTheDocument();
  });

  it('never asks for the old page with the new search text', async () => {
    respondWithPages(3);
    renderBrowser();
    await screen.findByText('Skill on page 0');
    await userEvent.click(screen.getByRole('button', { name: i18n.t('next') }));
    await screen.findByText('Skill on page 1');
    requested.mockClear();

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'java' } });
    await screen.findByText('Skill on page 0');

    expect(requested).not.toHaveBeenCalledWith('1', 'java');
  });
});
