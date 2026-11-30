import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import { SkillList } from '../SkillList';
import { server } from '@/test/mocks/server';
import { mockSkills, skillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import {
  getGetSkillsMockHandler400,
  getGetSkillsMockHandler404,
} from '@/api/generated/skills/skills.msw';
import { getDeleteSkillMockHandler500 } from '@/api/generated/admin-skills/admin-skills.msw';
import { http, HttpResponse } from 'msw/http';
import type { SkillDto } from '@/api/generated/skills/skills.schemas';

describe('SkillList', () => {
  beforeEach(() => {
    // Reset mock skills before each test
    server.use(...skillsBackedBy(mockSkills));
  });

  describe('rendering skills', () => {
    it('displays all skills from the API', async () => {
      server.use(...skillsBackedBy(mockSkills));

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      for (const skill of mockSkills) {
        expect(screen.getByText(skill.name!)).toBeInTheDocument();
      }
    });

    it('displays skills in a table with name and delete columns', async () => {
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      const table = screen.getByRole('table');
      expect(table).toBeInTheDocument();

      expect(screen.getByText('Osaamisen nimi')).toBeInTheDocument(); // skillName in Finnish
      expect(screen.getByText('Poista')).toBeInTheDocument(); // delete in Finnish
    });

    it('shows empty state when no skills exist', async () => {
      server.use(...skillsBackedBy([]));

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      expect(screen.getByText('Ei osaamisia')).toBeInTheDocument(); // noSkills in Finnish
    });

    it('shows loading state while fetching', () => {
      renderWithProviders(<SkillList />);

      expect(screen.getByRole('progressbar')).toBeInTheDocument();
    });
  });

  describe('sorting', () => {
    it('allows sorting by skill name', async () => {
      const skills: SkillDto[] = [
        { id: '1', name: 'Zebra' },
        { id: '2', name: 'Apple' },
        { id: '3', name: 'Mango' },
      ];
      server.use(...skillsBackedBy(skills));

      renderWithProviders(<SkillList />, { initialRoute: '/skills?order=asc' });

      // Wait for initial load with ascending order
      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      // Verify ascending order: Apple, Mango, Zebra
      const getSkillNames = () =>
        screen
          .getAllByRole('row')
          .slice(1)
          .map(row => row.textContent?.replace(/\s+/g, ' ').trim());

      let skillNames = getSkillNames();
      expect(skillNames[0]).toContain('Apple');
      expect(skillNames[1]).toContain('Mango');
      expect(skillNames[2]).toContain('Zebra');

      // Click to toggle to descending order
      const sortButton = screen.getByRole('button', { name: /osaamisen nimi/i });
      await userEvent.click(sortButton);

      // Wait for descending order: Zebra, Mango, Apple
      await waitFor(() => {
        const names = getSkillNames();
        expect(names[0]).toContain('Zebra');
      });

      skillNames = getSkillNames();
      expect(skillNames[0]).toContain('Zebra');
      expect(skillNames[1]).toContain('Mango');
      expect(skillNames[2]).toContain('Apple');
    });

    it('shows sort direction indicator', async () => {
      server.use(...skillsBackedBy(mockSkills));

      renderWithProviders(<SkillList />, { initialRoute: '/skills?order=asc' });

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      // TableSortLabel should be present and active
      const sortLabel = screen.getByRole('button', { name: /osaamisen nimi/i });
      expect(sortLabel).toBeInTheDocument();
    });
  });

  describe('filtering/search', () => {
    it('shows "no results" message when search has no matches', async () => {
      server.use(...skillsBackedBy(mockSkills));

      // Simulate a search that will return no results
      // Need to wait for debounce (500ms) to take effect
      renderWithProviders(<SkillList />, { initialRoute: '/skills?search=nonexistent&order=asc' });

      // Wait for debounce + query + render cycle
      await waitFor(
        () => {
          expect(screen.getByText('Ei vastaavia osaamisia')).toBeInTheDocument();
        },
        { timeout: 2000 }
      );
    });

    it('displays filtered skills when search matches', async () => {
      const skills: SkillDto[] = [
        { id: '1', name: 'TypeScript' },
        { id: '2', name: 'JavaScript' },
        { id: '3', name: 'Python' },
      ];
      server.use(...skillsBackedBy(skills));

      renderWithProviders(<SkillList />, { initialRoute: '/skills?search=script&order=asc' });

      // Wait for filter to take effect - Python should disappear after debounce
      // This confirms both: data loaded AND filter applied
      await waitFor(
        () => {
          expect(screen.getByText('TypeScript')).toBeInTheDocument();
          expect(screen.queryByText('Python')).not.toBeInTheDocument();
        },
        { timeout: 3000 }
      );

      expect(screen.getByText('JavaScript')).toBeInTheDocument();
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

      await waitFor(() => {
        expect(screen.getByText('Skill 01')).toBeInTheDocument();
      });

      expect(screen.getByText('Skill 20')).toBeInTheDocument();
      expect(screen.queryByText('Skill 21')).not.toBeInTheDocument();
      expect(screen.getByText('1–20 of 25')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Go to previous page' })).toBeDisabled();
    });

    it('moves to the next page', async () => {
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await userEvent.click(await screen.findByRole('button', { name: 'Go to next page' }));

      await waitFor(() => {
        expect(screen.getByText('Skill 21')).toBeInTheDocument();
      });

      expect(screen.queryByText('Skill 01')).not.toBeInTheDocument();
      expect(screen.getByText('21–25 of 25')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Go to next page' })).toBeDisabled();
    });

    it('changes the number of rows per page', async () => {
      server.use(...skillsBackedBy(manySkills));

      renderWithProviders(<SkillList />);

      await userEvent.click(await screen.findByRole('combobox'));
      await userEvent.click(screen.getByRole('option', { name: '10' }));

      await waitFor(() => {
        expect(screen.getByText('1–10 of 25')).toBeInTheDocument();
      });

      expect(screen.getByText('Skill 10')).toBeInTheDocument();
      expect(screen.queryByText('Skill 11')).not.toBeInTheDocument();
    });
  });

  describe('delete functionality', () => {
    it('has a delete button for each skill', async () => {
      server.use(
        ...skillsBackedBy([
          { id: '1', name: 'React' },
          { id: '2', name: 'Vue' },
        ])
      );

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      const deleteButtons = screen.getAllByRole('button', { name: 'Poista' }); // Delete buttons with aria-label
      expect(deleteButtons.length).toBe(2);
    });

    it('removes skill from list after successful delete', async () => {
      server.use(
        ...skillsBackedBy([
          { id: '1', name: 'React' },
          { id: '2', name: 'Vue' },
        ])
      );

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      const reactRow = screen.getByText('React').closest('tr')!;
      const deleteButton = within(reactRow).getByRole('button');

      await userEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.queryByText('React')).not.toBeInTheDocument();
      });

      expect(screen.getByText('Vue')).toBeInTheDocument();
    });
  });

  describe('error handling', () => {
    it('displays error alert when API returns an error', async () => {
      // Use 400 error (client error) to avoid retry logic
      server.use(getGetSkillsMockHandler400(problemBody(400)));

      renderWithProviders(<SkillList />);

      await waitFor(
        () => {
          expect(screen.getByRole('alert')).toBeInTheDocument();
        },
        { timeout: 3000 }
      );
    });

    it('displays delete error when deletion fails', async () => {
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      server.use(getDeleteSkillMockHandler500(problemBody(500)));

      const deleteButton = screen.getByRole('button', { name: 'Poista' });
      await userEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });
    });

    it('allows dismissing delete error', async () => {
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));

      renderWithProviders(<SkillList />);

      await waitFor(() => {
        expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
      });

      server.use(getDeleteSkillMockHandler500(problemBody(500)));

      const deleteButton = screen.getByRole('button', { name: 'Poista' });
      await userEvent.click(deleteButton);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });

      const closeButton = within(screen.getByRole('alert')).getByRole('button');
      await userEvent.click(closeButton);

      await waitFor(() => {
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      });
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
      server.use(getGetSkillsMockHandler404(problemBody(404, 'not-found')));

      renderWithProviders(<SkillList />);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Pyydettyä resurssia ei löytynyt.'
      );
    });

    it('shows the generic text for a 4xx problem without a known type', async () => {
      server.use(getGetSkillsMockHandler400(problemBody(400)));

      renderWithProviders(<SkillList />);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Odottamaton virhe. Yritä uudelleen.'
      );
    });

    it('shows the server error text when a delete fails with a non-JSON 500', async () => {
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));
      renderWithProviders(<SkillList />);
      const deleteButton = await screen.findByRole('button', { name: 'Poista' });

      server.use(
        http.delete('*/v1/admin/skills/:id', () => new HttpResponse('boom', { status: 500 }))
      );
      await userEvent.click(deleteButton);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'Palvelinvirhe. Yritä myöhemmin uudelleen.'
      );
    });
  });
});
