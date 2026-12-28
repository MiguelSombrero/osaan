import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAddSkillMockHandler,
  getAddSkillMockHandler400,
  getAddSkillMockHandler409,
  getAddSkillMockHandler500,
  getGetSkillByNameMockHandler,
  getGetSkillByNameMockHandler404,
  getGetSkillByNameMockHandler500,
  getGetSkillsMockHandler,
} from '@/api/generated/skills/skills.msw';
import { useCompetenceSelection } from '@/hooks/use-competence-selection';
import { SkillBrowser } from '../skill-browser';
import { renderWithProviders } from '@/test/renderWithProviders';
import { server } from '@/test/mocks/server';

const requested = vi.fn<(page: string | null, query: string | null) => void>();

function respondWithPages(totalPages: number, pending?: Promise<void>) {
  server.use(
    getGetSkillsMockHandler(async ({ request }) => {
      const url = new URL(request.url);
      const page = Number(url.searchParams.get('page') ?? 0);
      requested(url.searchParams.get('page'), url.searchParams.get('query'));
      if (page || url.searchParams.has('query')) await pending;
      return {
        skills: [{ id: `00000000-0000-4000-8000-00000000000${page}`, name: `Skill on page ${page}`, approved: true, source: 'ADMIN' as const }],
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
    <SkillBrowser selectedSkills={new Map()} onToggle={vi.fn()} onRate={vi.fn()} onSelect={vi.fn()} />
  );
}

const searchBox = () => screen.getByRole('searchbox', { name: 'Hae osaamisia…' });
const offer = (name: string) => screen.queryByRole('button', { name: `Lisää “${name}”` });

/** A catalogue whose search matches parts of names, as the service does, in one page unless `total` says more */
function catalogue(names: string[], total?: number) {
  server.use(
    getGetSkillsMockHandler(({ request }) => {
      const query = new URL(request.url).searchParams.get('query') ?? '';
      const skills = names
        .filter((name) => name.includes(query.toLowerCase()))
        .map((name, index) => ({ id: `10000000-0000-4000-8000-00000000000${index}`, name, approved: true, source: 'ADMIN' as const }));
      return {
        skills,
        page: 0,
        size: 12,
        totalElements: total ?? skills.length,
        totalPages: total ? 2 : 1,
        first: true,
        last: !total,
      };
    }),
    getGetSkillByNameMockHandler404()
  );
}

const elm = { id: '20000000-0000-4000-8000-000000000000', name: 'elm', source: 'USER' as const, approved: false };

function SelectingBrowser() {
  const { selected, toggle, select, setRating } = useCompetenceSelection();
  return <SkillBrowser selectedSkills={selected} onToggle={toggle} onSelect={select} onRate={setRating} />;
}

async function searchFor(user: ReturnType<typeof userEvent.setup>, text: string) {
  renderWithProviders(<SelectingBrowser />);
  await user.type(searchBox(), text);
}

async function clickAdd(user: ReturnType<typeof userEvent.setup>, name = 'elm') {
  await user.click(await screen.findByRole('button', { name: `Lisää “${name}”` }));
}

describe('SkillBrowser', () => {
  beforeEach(() => {
    requested.mockReset();
  });

  it('returns focus to search after clearing', async () => {
    const user = userEvent.setup();
    renderBrowser();
    await user.type(searchBox(), 'java');
    await user.click(screen.getByRole('button', { name: 'Tyhjennä haku' }));
    expect(searchBox()).toHaveFocus();
    expect(searchBox()).toHaveValue('');
  });

  it('keeps the current page and blocks repeat presses while the next page loads', async () => {
    const user = userEvent.setup();
    const pending = Promise.withResolvers<void>();
    respondWithPages(3, pending.promise);
    renderBrowser();
    await screen.findByText('Skill on page 0');
    const next = screen.getByRole('button', { name: 'Seuraava' });
    const previous = screen.getByRole('button', { name: 'Edellinen' });
    await user.click(next);
    await waitFor(() => expect(requested).toHaveBeenLastCalledWith('1', null));
    expect(screen.getByText('Skill on page 0')).toBeVisible();
    expect(next).toHaveAttribute('aria-disabled', 'true');
    await user.keyboard('{Enter}');
    pending.resolve();
    await screen.findByText('Skill on page 1');
    await user.click(next);
    await screen.findByText('Skill on page 2');
    await user.click(previous);
    expect(await screen.findByText('Skill on page 1')).toBeVisible();
  });

  it('withholds the previous list and add offer during a new search', async () => {
    const user = userEvent.setup();
    const pending = Promise.withResolvers<void>();
    respondWithPages(1, pending.promise);
    renderBrowser();
    await screen.findByText('Skill on page 0');
    await user.type(searchBox(), 'java');
    await waitFor(() => expect(requested).toHaveBeenLastCalledWith('0', 'java'));
    expect(screen.queryByText('Skill on page 0')).not.toBeInTheDocument();
    expect(offer('java')).not.toBeInTheDocument();
    pending.resolve();
    expect(await screen.findByRole('button', { name: 'Lisää “java”' })).toBeVisible();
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
      <SkillBrowser selectedSkills={new Map()} owned={new Map([['Skill on page 0', 4]])} onToggle={vi.fn()} onRate={vi.fn()} onSelect={vi.fn()} />
    );

    expect(await screen.findByRole('checkbox', { name: 'Skill on page 0' })).toHaveAccessibleDescription(
      'Osaamisissasi: Edistynyt'
    );
    expect(screen.getByText('1 osaaminen')).toBeInTheDocument();
    expect(screen.queryByText('Napsauta valitaksesi')).not.toBeInTheDocument();
  });

  it('offers to add a searched name that no skill has, below the matches of part of it', async () => {
    const user = userEvent.setup();
    catalogue(['docker']);
    await searchFor(user, ' C ');

    expect(await screen.findByRole('button', { name: 'Lisää “c”' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'docker' })).toBeInTheDocument();
  });

  it('offers nothing before a search, nor for a name a skill has, whatever its case', async () => {
    const user = userEvent.setup();
    catalogue(['docker']);
    renderWithProviders(<SelectingBrowser />);
    await screen.findByRole('checkbox', { name: 'docker' });
    expect(screen.queryByRole('button', { name: /^Lisää “/ })).not.toBeInTheDocument();

    await user.type(searchBox(), 'Docker');
    await screen.findByRole('checkbox', { name: 'docker' });
    await new Promise((resolve) => setTimeout(resolve, 450));

    expect(screen.queryByRole('button', { name: /^Lisää “/ })).not.toBeInTheDocument();
  });

  it('offers nothing until it knows that no other page holds the name', async () => {
    const user = userEvent.setup();
    catalogue(['ansible-c'], 20);
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const lookedUp = vi.fn();
    server.use(
      getGetSkillByNameMockHandler404(async () => {
        lookedUp();
        await answered;
        return { title: 'Not Found', status: 404 };
      })
    );
    await searchFor(user, 'c');
    await waitFor(() => expect(lookedUp).toHaveBeenCalled());
    expect(offer('c')).not.toBeInTheDocument();

    answer();

    expect(await screen.findByRole('button', { name: 'Lisää “c”' })).toBeInTheDocument();
    // "No such skill" is an answer, not a failed check
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('offers nothing when the name is on another page', async () => {
    const user = userEvent.setup();
    catalogue(['ansible-c'], 20);
    const lookedUp = vi.fn();
    server.use(
      getGetSkillByNameMockHandler(({ request }) => {
        lookedUp(new URL(request.url).searchParams.get('name'));
        return { id: elm.id, name: 'c', approved: true, source: 'ADMIN' as const };
      })
    );
    await searchFor(user, 'c');
    await waitFor(() => expect(lookedUp).toHaveBeenCalledWith('c'));
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(offer('c')).not.toBeInTheDocument();
  });

  it('adds the skill once, selected and ready to rate, and says that it waits', async () => {
    const user = userEvent.setup();
    catalogue([]);
    const added = vi.fn();
    let answer!: () => void;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      getAddSkillMockHandler(async ({ request }) => {
        added(await request.json());
        await answered;
        // The search, read again after the add, now has it too
        server.use(getGetSkillsMockHandler({ skills: [elm], first: true, last: true, size: 12, page: 0, totalElements: 1, totalPages: 1 }));
        return elm;
      })
    );
    await searchFor(user, 'Elm');

    await user.dblClick(await screen.findByRole('button', { name: 'Lisää “elm”' }));
    answer();

    expect(await screen.findByRole('checkbox', { name: 'elm' })).toBeChecked();
    expect(added).toHaveBeenCalledExactlyOnceWith({ name: 'elm' });
    expect(screen.getByRole('button', { name: '1 — Aloittelija' })).toHaveFocus();
    expect(screen.getByText(/“elm” lisätty\. Se odottaa ylläpitäjän hyväksyntää/).closest('[role="status"]')).not.toBeNull();
    expect(screen.getByRole('group', { name: 'elm' })).toHaveTextContent('Odottaa hyväksyntää');
    expect(offer('elm')).not.toBeInTheDocument();
    expect(searchBox()).toHaveValue('Elm');
    await screen.findByText('1 osaaminen');
    expect(screen.getAllByRole('checkbox', { name: 'elm' })).toHaveLength(1);

    // Saving empties the selection as this does, and the request to rate and save must not stay
    await user.click(screen.getByRole('button', { name: 'Poista elm' }));
    expect(screen.queryByText(/“elm” lisätty/)).not.toBeInTheDocument();
  });

  it('does not call the skill an admin adds waiting', async () => {
    const user = userEvent.setup();
    catalogue([]);
    server.use(getAddSkillMockHandler({ ...elm, source: 'ADMIN', approved: true }));
    await searchFor(user, 'elm');

    await clickAdd(user);

    expect(await screen.findByRole('checkbox', { name: 'elm' })).toBeChecked();
    expect(screen.getByText(/“elm” lisätty\./)).toBeInTheDocument();
    expect(screen.queryByText(/odottaa/i)).not.toBeInTheDocument();
  });

  it.each([
    ['someone else added first', { title: 'Conflict', status: 409 }],
    ['that waits, when an admin adds it', { type: 'urn:osaan:problem:skill-awaits-review', title: 'Conflict', status: 409 }],
  ])('selects the skill %s', async (_case, problem) => {
    const user = userEvent.setup();
    catalogue([]);
    let taken = false;
    server.use(
      getAddSkillMockHandler409(() => {
        taken = true;
        return problem;
      }),
      // Not there when searched for, there once the add is refused
      http.get('*/api/skills/by-name', () =>
        taken ? HttpResponse.json(elm) : HttpResponse.json({ title: 'Not Found', status: 404 }, { status: 404 })
      )
    );
    await searchFor(user, 'elm');

    await clickAdd(user);

    expect(await screen.findByRole('checkbox', { name: 'elm' })).toBeChecked();
    expect(screen.getByText(/“elm” oli jo luettelossa/)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['an invalid name', getAddSkillMockHandler400(), 'enintään 50 merkkiä'],
    [
      'the limit of waiting skills',
      getAddSkillMockHandler409({ type: 'urn:osaan:problem:skill-waiting-limit', title: 'Conflict', status: 409 }),
      '20 osaamista odottamassa',
    ],
    ['a failed request', getAddSkillMockHandler500(), 'Palvelussa tapahtui virhe'],
  ])('explains %s and keeps the searched text', async (_case, handler, message) => {
    const user = userEvent.setup();
    catalogue([]);
    server.use(handler);
    await searchFor(user, 'elm');

    await clickAdd(user);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(searchBox()).toHaveValue('elm');
    expect(offer('elm')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'elm' })).not.toBeInTheDocument();
  });

  it('explains that the name could not be checked, and checks again', async () => {
    const user = userEvent.setup();
    catalogue(['ansible-c'], 20);
    server.use(getGetSkillByNameMockHandler500());
    await searchFor(user, 'c');
    expect(await screen.findByRole('alert')).toHaveTextContent('Nimeä “c” ei voitu tarkistaa');
    expect(offer('c')).not.toBeInTheDocument();

    server.use(getGetSkillByNameMockHandler404());
    await user.click(screen.getByRole('button', { name: 'Yritä uudelleen' }));

    expect(await screen.findByRole('button', { name: 'Lisää “c”' })).toBeInTheDocument();
  });

  it('marks a waiting skill among the results', async () => {
    server.use(
      getGetSkillsMockHandler({
        skills: [elm, { id: '30000000-0000-4000-8000-000000000000', name: 'java', approved: true, source: 'ADMIN' as const }],
        first: true, last: true, size: 12,
        page: 0,
        totalElements: 2,
        totalPages: 1,
      })
    );
    renderWithProviders(<SelectingBrowser />);

    expect(await screen.findByRole('group', { name: 'elm' })).toHaveTextContent('Odottaa hyväksyntää');
    expect(screen.getByRole('group', { name: 'java' })).not.toHaveTextContent('Odottaa');
  });
});
