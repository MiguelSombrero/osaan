import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import SkillForm from '../SkillForm';
import { server } from '@/test/mocks/server';
import { skillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import {
  getCreateSkillMockHandler,
  getCreateSkillMockHandler400,
  getCreateSkillMockHandler401,
  getCreateSkillMockHandler500,
} from '@/api/generated/admin-skills/admin-skills.msw';
import { http, HttpResponse } from 'msw/http';

describe('SkillForm', () => {
  beforeEach(() => {
    server.use(...skillsBackedBy([]));
  });

  describe('validation', () => {
    it('shows error when skill name is empty and field is touched', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);
      const input = screen.getByLabelText('Osaamisen nimi');

      await user.type(input, 'test');
      await user.clear(input);
      await user.tab();

      expect(await screen.findByText('Osaamisen nimi on pakollinen')).toBeInTheDocument();
    });

    it('accepts 50 characters and rejects the 51st', async () => {
      const tooLong = 'Osaamisen nimi saa olla enintään 50 merkkiä';
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);
      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      // Paste: typing 50 characters one by one is slow
      await user.click(input);
      await user.paste('a'.repeat(51));

      expect(await screen.findByText(tooLong)).toBeInTheDocument();
      expect(button).toBeDisabled();

      await user.type(input, '{Backspace}');

      await waitFor(() => expect(screen.queryByText(tooLong)).not.toBeInTheDocument());
      expect(button).toBeEnabled();
    });
  });

  describe('form submission', () => {
    it('creates the trimmed skill and clears the input', async () => {
      const posted = vi.fn();
      server.use(
        getCreateSkillMockHandler(async ({ request }) => {
          posted(await request.json());
          return { id: '1', name: 'React' };
        })
      );
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);
      const input = screen.getByLabelText('Osaamisen nimi');

      await user.type(input, '  React  ');
      await user.click(screen.getByRole('button', { name: /lisää/i }));

      await waitFor(() => expect(input).toHaveValue(''));
      expect(posted).toHaveBeenCalledWith({ name: 'React' });
    });
  });

  describe('search integration', () => {
    it('syncs initial search term from URL to input', async () => {
      renderWithProviders(<SkillForm />, {
        initialRoute: '/?search=Python&page=0&size=20&order=asc',
      });

      expect(await screen.findByDisplayValue('Python')).toBe(screen.getByLabelText('Osaamisen nimi'));
    });
  });

  describe('duplicate prevention', () => {
    it('disables add button only while the name matches a skill exactly (case-insensitive)', async () => {
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);
      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      // The name is searched 500 ms after the last key
      await user.type(input, 'react');
      await waitFor(() => expect(button).toBeDisabled(), { timeout: 1500 });

      await user.type(input, ' native');
      await waitFor(() => expect(button).toBeEnabled(), { timeout: 1500 });
    });
  });

  describe('error handling', () => {
    it('allows dismissing error alert', async () => {
      server.use(getCreateSkillMockHandler500(problemBody(500)));
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      await user.type(screen.getByLabelText('Osaamisen nimi'), 'Test');
      await user.click(screen.getByRole('button', { name: /lisää/i }));
      await user.click(within(await screen.findByRole('alert')).getByRole('button'));

      await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    });
  });

  describe('alert texts', () => {
    async function submit(name: string) {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);
      await user.type(screen.getByLabelText('Osaamisen nimi'), name);
      await user.click(screen.getByRole('button', { name: /lisää/i }));
      return screen.findByRole('alert');
    }

    it('asks the user to check the input on a validation problem', async () => {
      server.use(getCreateSkillMockHandler400(problemBody(400, 'validation-error')));

      expect(await submit('Kotlin')).toHaveTextContent(
        'Tarkista syöttämäsi tiedot ja yritä uudelleen.'
      );
    });

    it('asks a signed-out user to sign in when the backend answers 401', async () => {
      server.use(getCreateSkillMockHandler401(problemBody(401, 'unauthorized')));

      expect(await submit('Kotlin')).toHaveTextContent('Kirjaudu sisään jatkaaksesi.');
    });

    // No generated handler answers 503 or a network error: the spec declares neither
    it('says the service is unavailable on a 503 problem', async () => {
      server.use(http.post('*/v1/admin/skills', () => problemResponse(503, 'service-unavailable')));

      expect(await submit('Kotlin')).toHaveTextContent(
        'Palvelu ei ole tilapäisesti käytettävissä. Yritä myöhemmin uudelleen.'
      );
    });

    it('says the server cannot be reached on a network error', async () => {
      server.use(http.post('*/v1/admin/skills', () => HttpResponse.error()));

      expect(await submit('Kotlin')).toHaveTextContent('Yhteyttä palvelimeen ei saatu.');
    });
  });
});
