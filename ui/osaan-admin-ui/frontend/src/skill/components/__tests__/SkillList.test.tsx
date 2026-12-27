import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import { SkillList as List } from '../SkillList';
import { SkillNotice, SkillNoticeProvider } from '../SkillNotice';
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

// The list posts its outcomes to the page's one status area, rendered here beside it
const SkillList = () => (
  <SkillNoticeProvider>
    <SkillNotice />
    <List />
  </SkillNoticeProvider>
);

/** The skill names in the table's rows, top to bottom. */
const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[0].textContent);

type User = ReturnType<typeof userEvent.setup>;

/** Clicks the trash icon in the skill's row and returns the confirmation dialog it opens. */
async function openDeleteDialog(user: User, name: string) {
  await user.click(await screen.findByRole('button', { name: `Poista ${name}` }));
  return screen.findByRole('dialog', { name: 'Poistetaanko osaaminen?' });
}

/** The confirmation button: it names the skill like the row's button does. */
const confirmButton = (dialog: HTMLElement, name: string) =>
  within(dialog).getByRole('button', { name: `Poista “${name}”` });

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
        { source: 'ADMIN' as const, approved: true, id: '1', name: 'Zebra' },
        { source: 'ADMIN' as const, approved: true, id: '2', name: 'Apple' },
        { source: 'ADMIN' as const, approved: true, id: '3', name: 'Mango' },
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
    expect(screen.getByText('Näytetään 0–0 / 0')).toBeInTheDocument();
    expect(screen.getByText('Sivu 1 / 1')).toBeInTheDocument();
  });

  it('displays filtered skills when search matches', async () => {
    server.use(
      ...skillsBackedBy([
        { source: 'ADMIN' as const, approved: true, id: '1', name: 'TypeScript' },
        { source: 'ADMIN' as const, approved: true, id: '2', name: 'JavaScript' },
        { source: 'ADMIN' as const, approved: true, id: '3', name: 'Python' },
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
      return { source: 'ADMIN' as const, approved: true, id: n, name: `Skill ${n}` };
    });

    it('shows the first page and the range of rows displayed', async () => {
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      expect(await screen.findByText('Näytetään 1–20 / 25')).toBeInTheDocument();
      expect(screen.getByText('Sivu 1 / 2')).toBeInTheDocument();
      expect(rowNames()).toEqual(manySkills.slice(0, 20).map(s => s.name));
      expect(screen.getByRole('button', { name: 'Edellinen' })).toHaveAttribute(
        'aria-disabled',
        'true'
      );
    });

    // A button that turns unavailable under the focus must keep it, as `disabled` would not
    it('keeps the focus on the button that reaches the last page, now unavailable', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);
      const next = await screen.findByRole('button', { name: 'Seuraava' });
      next.focus();
      await user.keyboard('{Enter}');

      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(20).map(s => s.name)));
      expect(next).toHaveAttribute('aria-disabled', 'true');
      expect(next).toHaveFocus();
      await user.click(next);
      expect(screen.getByText('Sivu 2 / 2')).toBeInTheDocument();
    });

    it('moves to the next page', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await user.click(await screen.findByRole('button', { name: 'Seuraava' }));

      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(20).map(s => s.name)));
      expect(screen.getByText('Näytetään 21–25 / 25')).toBeInTheDocument();
      expect(screen.getByText('Sivu 2 / 2')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Edellinen' }));
      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(0, 20).map(s => s.name)));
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
      await user.click(await screen.findByRole('button', { name: 'Seuraava' }));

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
      await user.click(confirmButton(dialog, 'Skill 21'));

      expect(await screen.findByText('Näytetään 1–20 / 20')).toBeInTheDocument();
      expect(rowNames()).toEqual(manySkills.slice(0, 20).map(s => s.name));
    });

    it('changes the number of rows per page', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await user.selectOptions(
        await screen.findByRole('combobox', { name: 'Rivejä sivulla' }),
        '10'
      );

      await waitFor(() => expect(rowNames()).toEqual(manySkills.slice(0, 10).map(s => s.name)));
      expect(screen.getByText('Näytetään 1–10 / 25')).toBeInTheDocument();
      expect(screen.getByText('Sivu 1 / 3')).toBeInTheDocument();
    });
  });

  it('names each delete button after its skill', async () => {
    server.use(
      ...skillsBackedBy([
        { source: 'ADMIN' as const, approved: true, id: '1', name: 'React' },
        { source: 'ADMIN' as const, approved: true, id: '2', name: 'Vue' },
      ])
    );

    renderWithProviders(<SkillList />);

    expect(await screen.findByRole('button', { name: 'Poista React' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Poista Vue' })).toBeInTheDocument();
  });

  it('announces the deleted skill in the status area that was there before', async () => {
    const user = userEvent.setup();
    server.use(
      ...skillsBackedBy([
        { source: 'ADMIN' as const, approved: true, id: '1', name: 'React' },
        { source: 'ADMIN' as const, approved: true, id: '2', name: 'Vue' },
      ])
    );

    renderWithProviders(<SkillList />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));

    await waitFor(() =>
      expect(status).toHaveTextContent('Osaaminen “React” poistettiin kaikilta profiileilta.')
    );
  });

  it('puts the focus on the list when the skill that had it is deleted', async () => {
    const user = userEvent.setup();
    server.use(
      ...skillsBackedBy([
        { source: 'ADMIN' as const, approved: true, id: '1', name: 'React' },
        { source: 'ADMIN' as const, approved: true, id: '2', name: 'Vue' },
      ])
    );

    renderWithProviders(<SkillList />);
    // Not before: a list that just loaded keeps the focus where the admin has it
    await screen.findByRole('button', { name: 'Poista React' });
    expect(screen.getByRole('button', { name: 'Osaamisen nimi' })).not.toHaveFocus();
    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));

    await waitFor(() => expect(rowNames()).toEqual(['Vue']));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Osaamisen nimi' })).toHaveFocus()
    );
    // Once: the focus is the admin's again afterwards
    const size = screen.getByRole('combobox', { name: 'Rivejä sivulla' });
    await user.selectOptions(size, '10');
    await waitFor(() => expect(screen.getByText('Sivu 1 / 1')).toBeInTheDocument());
    expect(size).toHaveFocus();
  });

  it('removes skill from list after successful delete', async () => {
    const user = userEvent.setup();
    server.use(
      ...skillsBackedBy([
        { source: 'ADMIN' as const, approved: true, id: '1', name: 'React' },
        { source: 'ADMIN' as const, approved: true, id: '2', name: 'Vue' },
      ])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));

    await waitFor(() => expect(rowNames()).toEqual(['Vue']));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks which skill is deleted and that every profile loses it', async () => {
    const user = userEvent.setup();
    server.use(...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }]));

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    expect(dialog).toHaveTextContent('Osaaminen “React” poistetaan kaikilta profiileilta.');
  });

  it('sends no request when the delete is cancelled', async () => {
    const user = userEvent.setup();
    const deleted: unknown[] = [];
    server.use(
      getDeleteSkillMockHandler(({ params }) => void deleted.push(params.skillId)),
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(within(dialog).getByRole('button', { name: 'Peruuta' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).toEqual([]);
    expect(rowNames()).toEqual(['React']);
  });

  it('closes the dialog on Escape when nothing is being deleted', async () => {
    const user = userEvent.setup();
    server.use(...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }]));

    renderWithProviders(<SkillList />);
    await openDeleteDialog(user, 'React');
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Poista React' })).toHaveFocus();
  });

  it('takes the last failure away once another delete starts', async () => {
    const user = userEvent.setup();
    let answer!: () => void;
    const answered = new Promise<void>(resolve => (answer = resolve));
    server.use(
      http.delete('*/v1/admin/skills/:id', () => problemResponse(500, 'server-error'), {
        once: true,
      }),
      getDeleteSkillMockHandler(async () => void (await answered)),
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);
    await user.click(confirmButton(await openDeleteDialog(user, 'React'), 'React'));
    await screen.findByRole('alert');
    await user.click(confirmButton(await openDeleteDialog(user, 'React'), 'React'));

    // The open dialog hides the page from the accessibility tree, the alert with it
    await waitFor(() =>
      expect(screen.queryByRole('alert', { hidden: true })).not.toBeInTheDocument()
    );
    answer();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Poista React' })).toBeNull());
  });

  it('keeps the dialog open while the delete runs, whatever is pressed', async () => {
    const user = userEvent.setup();
    let answer!: () => void;
    const answered = new Promise<void>(resolve => (answer = resolve));
    server.use(
      getDeleteSkillMockHandler(async () => void (await answered)),
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);
    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));
    await user.keyboard('{Escape}');

    // Outlasts the dialog's exit transition, which a close would start
    await new Promise(resolve => setTimeout(resolve, 400));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    answer();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('sends one delete when the confirmation is clicked twice', async () => {
    const user = userEvent.setup();
    const deleted: unknown[] = [];
    server.use(
      getDeleteSkillMockHandler(({ params }) => void deleted.push(params.skillId)),
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.dblClick(confirmButton(dialog, 'React'));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleted).toEqual(['1']);
  });

  it('says which skill could not be deleted', async () => {
    const user = userEvent.setup();
    // The first handler that matches answers
    server.use(
      getDeleteSkillMockHandler500(problemBody(500)),
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Osaamisen “React” poisto epäonnistui.');
    expect(alert).toHaveTextContent('Palvelinvirhe. Yritä myöhemmin uudelleen.');
    expect(screen.getByRole('button', { name: 'Poista React' })).toBeInTheDocument();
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
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));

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
      ...skillsBackedBy([{ source: 'ADMIN' as const, approved: true, id: '1', name: 'React' }])
    );

    renderWithProviders(<SkillList />);

    const dialog = await openDeleteDialog(user, 'React');
    await user.click(confirmButton(dialog, 'React'));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Palvelinvirhe. Yritä myöhemmin uudelleen.'
    );
  });

  it('marks the skills waiting for a decision, and only those', async () => {
    server.use(
      ...skillsBackedBy([
        { source: 'ADMIN' as const, id: '1', name: 'java', approved: true },
        { source: 'ADMIN' as const, id: '2', name: 'rust', approved: false },
      ])
    );

    renderWithProviders(<SkillList />);

    expect(await screen.findByRole('row', { name: /rust/ })).toHaveTextContent('Odottaa päätöstä');
    expect(screen.getByRole('row', { name: /java/ })).not.toHaveTextContent('Odottaa päätöstä');
  });
});
