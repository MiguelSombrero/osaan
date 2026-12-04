import { describe, it, expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import { SkillList } from '../SkillList';
import { server } from '@/test/mocks/server';
import { mockSkills, skillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import { getGetSkillsMockHandler403 } from '@/api/generated/skills/skills.msw';
import { getDeleteSkillMockHandler500 } from '@/api/generated/admin-skills/admin-skills.msw';
import { http, HttpResponse } from 'msw/http';
import type { SkillDto } from '@/api/generated/skills/skills.schemas';

/** The skill names in the table's rows, top to bottom. */
const rowNames = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map(row => within(row).getAllByRole('cell')[0].textContent);

describe('SkillList', () => {
  describe('rendering skills', () => {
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
  });

  describe('sorting', () => {
    it('allows sorting by skill name', async () => {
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

      await userEvent.click(screen.getByRole('button', { name: /osaamisen nimi/i }));

      await waitFor(() => expect(rowNames()).toEqual(['Zebra', 'Mango', 'Apple']));
    });
  });

  describe('filtering/search', () => {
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
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await userEvent.click(await screen.findByRole('button', { name: 'Go to next page' }));

      expect(await screen.findByText('21–25 of 25')).toBeInTheDocument();
      expect(rowNames()).toEqual(manySkills.slice(20).map(s => s.name));
      expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled();
    });

    it('changes the number of rows per page', async () => {
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await userEvent.click(await screen.findByRole('combobox'));
      await userEvent.click(screen.getByRole('option', { name: '10' }));

      expect(await screen.findByText('1–10 of 25')).toBeInTheDocument();
      expect(rowNames()).toEqual(manySkills.slice(0, 10).map(s => s.name));
    });
  });

  describe('delete functionality', () => {
    it('removes skill from list after successful delete', async () => {
      server.use(
        ...skillsBackedBy([
          { id: '1', name: 'React' },
          { id: '2', name: 'Vue' },
        ])
      );

      renderWithProviders(<SkillList />);

      const reactRow = (await screen.findByText('React')).closest('tr')!;
      await userEvent.click(within(reactRow).getByRole('button', { name: 'Poista' }));

      await waitFor(() => expect(rowNames()).toEqual(['Vue']));
    });
  });

  describe('error handling', () => {
    it('allows dismissing delete error', async () => {
      // The first handler that matches answers
      server.use(
        getDeleteSkillMockHandler500(problemBody(500)),
        ...skillsBackedBy([{ id: '1', name: 'React' }])
      );

      renderWithProviders(<SkillList />);

      await userEvent.click(await screen.findByRole('button', { name: 'Poista' }));
      await userEvent.click(within(await screen.findByRole('alert')).getByRole('button'));

      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    });
  });

  describe('alert texts', () => {
    // The spec declares no 401 for GET /v1/skills, so no generated handler answers it
    it('asks a signed-out user to sign in when the backend answers 401', async () => {
      server.use(http.get('*/v1/skills', () => problemResponse(401, 'unauthorized')));

      renderWithProviders(<SkillList />);

      expect(await screen.findByRole('alert')).toHaveTextContent('Kirjaudu sisään jatkaaksesi.');
    });

    it('says the resource was not found on a 404 problem', async () => {
      server.use(http.get('*/v1/skills', () => problemResponse(404, 'not-found')));

      renderWithProviders(<SkillList />);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Pyydettyä resurssia ei löytynyt.'
      );
    });

    it('shows the generic text for a 4xx problem without a known type', async () => {
      server.use(getGetSkillsMockHandler403(problemBody(403)));

      renderWithProviders(<SkillList />);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Odottamaton virhe. Yritä uudelleen.'
      );
    });

    it('shows the server error text when a delete fails with a non-JSON 500', async () => {
      server.use(
        http.delete('*/v1/admin/skills/:id', () => new HttpResponse('boom', { status: 500 })),
        ...skillsBackedBy([{ id: '1', name: 'React' }])
      );

      renderWithProviders(<SkillList />);

      await userEvent.click(await screen.findByRole('button', { name: 'Poista' }));

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Palvelinvirhe. Yritä myöhemmin uudelleen.'
      );
    });
  });
});
