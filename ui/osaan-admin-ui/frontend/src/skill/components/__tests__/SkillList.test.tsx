import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import { SkillList } from '../SkillList';
import { server } from '@/test/mocks/server';
import { mockSkills, skillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import { getGetSkillsMockHandler403 } from '@/api/generated/skills/skills.msw';
import {
  getDeleteSkillMockHandler,
  getDeleteSkillMockHandler500,
} from '@/api/generated/admin-skills/admin-skills.msw';
import { http, HttpResponse } from 'msw/http';
import type { SkillDto } from '@/api/generated/skills/skills.schemas';

/** The skill names in the table's rows, top to bottom. */
const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[0].textContent);

type User = ReturnType<typeof userEvent.setup>;

/** Clicks the trash icon in the skill's row and returns the confirmation dialog it opens. */
async function openDeleteDialog(user: User, name: string) {
  const row = (await screen.findByText(name)).closest('tr')!;
  await user.click(within(row).getByRole('button', { name: 'Poista' }));
  return screen.findByRole('dialog', { name: 'Poistetaanko osaaminen?' });
}

describe('SkillList', () => {
  it('displays all skills from the API', async () => {
    server.use(...skillsBackedBy(mockSkills));

    renderWithProviders(<SkillList />);

    expect(await screen.findByText(mockSkills[0].name)).toBeInTheDocument();
    for (const skill of mockSkills) {
      expect(screen.getByText(skill.name)).toBeInTheDocument();
    }
  });

  it('shows empty state when no skills exist', async () => {
    server.use(...skillsBackedBy([]));

    renderWithProviders(<SkillList />);

    expect(await screen.findByText('Ei osaamisia')).toBeInTheDocument();
  });

  it('shows loading state while fetching', () => {
    renderWithProviders(<SkillList />);

    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('allows sorting by skill name', async () => {
    const user = userEvent.setup();
    server.use(
      ...skillsBackedBy([
        { id: '1', name: 'Zebra' },
        { id: '2', name: 'Apple' },
        { id: '3', name: 'Mango' },
      ])
    );

    renderWithProviders(<SkillList />, { initialRoute: '/skills?order=asc' });

    await screen.findByText('Apple');
    expect(rowNames()).toEqual(['Apple', 'Mango', 'Zebra']);

    await user.click(screen.getByRole('button', { name: /osaamisen nimi/i }));

    await waitFor(() => expect(rowNames()).toEqual(['Zebra', 'Mango', 'Apple']));
  });

  it('shows "no results" message when search has no matches', async () => {
    server.use(...skillsBackedBy(mockSkills));

    renderWithProviders(<SkillList />, { initialRoute: '/skills?search=nonexistent&order=asc' });

    // The search term is debounced by 500 ms before it is queried
    expect(
      await screen.findByText('Ei vastaavia osaamisia', {}, { timeout: 2000 })
    ).toBeInTheDocument();
  });

  it('displays filtered skills when search matches', async () => {
    server.use(
      ...skillsBackedBy([
        { id: '1', name: 'TypeScript' },
        { id: '2', name: 'JavaScript' },
        { id: '3', name: 'Python' },
      ])
    );

    renderWithProviders(<SkillList />, { initialRoute: '/skills?search=script&order=asc' });

    await waitFor(() => expect(rowNames()).toEqual(['JavaScript', 'TypeScript']), {
      timeout: 2000,
    });
  });

  describe('paging', () => {
    // 25 skills, Skill 01 .. Skill 25, so name order is numeric order
    const manySkills: SkillDto[] = Array.from({ length: 25 }, (_, i) => {
      const n = String(i + 1).padStart(2, '0');
      return { id: n, name: `Skill ${n}` };
    });

    it('shows the first page and the range of rows displayed', async () => {
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      expect(await screen.findByText('1–20 of 25')).toBeInTheDocument();
      expect(rowNames()).toEqual(manySkills.slice(0, 20).map(s => s.name));
      expect(screen.getByRole('button', { name: 'Go to previous page' })).toBeDisabled();
    });

    it('moves to the next page', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await user.click(await screen.findByRole('button', { name: 'Go to next page' }));

      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(20).map(s => s.name)));
      expect(screen.getByText('21–25 of 25')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled();
    });

    it('keeps the rows, marked busy, while the next page loads', async () => {
      const user = userEvent.setup();
      let answerPage2!: () => void;
      const page2 = new Promise<void>(resolve => (answerPage2 = resolve));
      server.use(
        // Answers nothing itself: the request falls through to the list once page2 resolves
        http.get('*/v1/skills', async ({ request }) => {
          if (new URL(request.url).searchParams.get('page') === '1') await page2;
        }),
        ...skillsBackedBy(manySkills)
      );

      renderWithProviders(<SkillList />);
      await user.click(await screen.findByRole('button', { name: 'Go to next page' }));

      expect(rowNames()).toEqual(manySkills.slice(0, 20).map(s => s.name));
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');

      answerPage2();
      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(20).map(s => s.name)));
      expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'false');
    });

    it('moves to the last page when deleting its only skill', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy(manySkills.slice(0, 21)));

      renderWithProviders(<SkillList />, { initialRoute: '/skills?page=1' });

      const dialog = await openDeleteDialog(user, 'Skill 21');
      await user.click(within(dialog).getByRole('button', { name: 'Poista' }));

      expect(await screen.findByText('1–20 of 20')).toBeInTheDocument();
      expect(rowNames()).toEqual(manySkills.slice(0, 20).map(s => s.name));
    });

    it('changes the number of rows per page', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await user.click(await screen.findByRole('combobox'));
      await user.click(screen.getByRole('option', { name: '10' }));

      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(0, 10).map(s => s.name)));
      expect(screen.getByText('1–10 of 25')).toBeInTheDocument();
    });
  });

  it('removes skill from list after successful delete', async () => {
    const user = userEvent.setup();
    server.use(
      ...skillsBackedBy([
        { id: '1', name: 'React' },
        { id: '2', name: 'Vue' },
      ])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(within(dialog).getByRole('button', { name: 'Poista' }));

    await waitFor(() => expect(rowNames()).toEqual(['Vue']));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks which skill is deleted and that every profile loses it', async () => {
    const user = userEvent.setup();
    server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    expect(dialog).toHaveTextContent('Osaaminen "React" poistetaan kaikilta profiileilta.');
  });

  it('sends no request when the delete is cancelled', async () => {
    const user = userEvent.setup();
    const deleted: unknown[] = [];
    server.use(
      getDeleteSkillMockHandler(({ params }) => void deleted.push(params.skillId)),
      ...skillsBackedBy([{ id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(within(dialog).getByRole('button', { name: 'Peruuta' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).toEqual([]);
    expect(rowNames()).toEqual(['React']);
  });

  it('sends one delete when the confirmation is clicked twice', async () => {
    const user = userEvent.setup();
    const deleted: unknown[] = [];
    server.use(
      getDeleteSkillMockHandler(({ params }) => void deleted.push(params.skillId)),
      ...skillsBackedBy([{ id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.dblClick(within(dialog).getByRole('button', { name: 'Poista' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).toEqual(['1']);
  });

  it('allows dismissing delete error', async () => {
    const user = userEvent.setup();
    // The first handler that matches answers
    server.use(
      getDeleteSkillMockHandler500(problemBody(500)),
      ...skillsBackedBy([{ id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(within(dialog).getByRole('button', { name: 'Poista' }));
    await user.click(within(await screen.findByRole('alert')).getByRole('button'));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  // The spec declares no 401 for GET /v1/skills, so no generated handler answers it
  it('sends a user whose session has expired to sign in when a list call answers 401', async () => {
    server.use(http.get('*/v1/skills', () => problemResponse(401, 'unauthorized')));

    renderWithProviders(<SkillList />);

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith('/api/login'));
  });

  it('sends a user whose session has expired to sign in when a delete answers 401', async () => {
    const user = userEvent.setup();
    server.use(
      http.delete('*/v1/admin/skills/:id', () => problemResponse(401, 'unauthorized')),
      ...skillsBackedBy([{ id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(within(dialog).getByRole('button', { name: 'Poista' }));

    await waitFor(() => expect(window.location.assign).toHaveBeenCalledWith('/api/login'));
  });

  it('says the resource was not found on a 404 problem', async () => {
    server.use(http.get('*/v1/skills', () => problemResponse(404, 'not-found')));

    renderWithProviders(<SkillList />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Pyydettyä resurssia ei löytynyt.');
  });

  it('shows the generic text for a 4xx problem without a known type', async () => {
    server.use(getGetSkillsMockHandler403(problemBody(403)));

    renderWithProviders(<SkillList />);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Odottamaton virhe. Yritä uudelleen.'
    );
  });

  it('shows the server error text when a delete fails with a non-JSON 500', async () => {
    const user = userEvent.setup();
    server.use(
      http.delete('*/v1/admin/skills/:id', () => new HttpResponse('boom', { status: 500 })),
      ...skillsBackedBy([{ id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(within(dialog).getByRole('button', { name: 'Poista' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Palvelinvirhe. Yritä myöhemmin uudelleen.'
    );
  });
});
