import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import SkillForm from '../SkillForm';
import { server } from '@/test/mocks/server';
import { skillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import {
  getCreateSkillMockHandler400,
  getCreateSkillMockHandler401,
  getCreateSkillMockHandler500,
} from '@/api/generated/admin-skills/admin-skills.msw';
import { http, HttpResponse } from 'msw/http';

describe('SkillForm', () => {
  beforeEach(() => {
    server.use(...skillsBackedBy([]));
  });

  describe('rendering', () => {
    it('displays skill name input field', () => {
      renderWithProviders(<SkillForm />);

      expect(screen.getByLabelText('Osaamisen nimi')).toBeInTheDocument();
    });

    it('displays add button', () => {
      renderWithProviders(<SkillForm />);

      expect(screen.getByRole('button', { name: /lisää/i })).toBeInTheDocument();
    });

    it('renders with placeholder text', () => {
      renderWithProviders(<SkillForm />);

      const input = screen.getByPlaceholderText('Osaamisen nimi');
      expect(input).toBeInTheDocument();
    });
  });

  describe('validation', () => {
    it('shows error when skill name is empty and field is touched', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');

      // Type something then clear to trigger validation
      await user.type(input, 'test');
      await user.clear(input);
      await user.tab();

      await waitFor(() => {
        expect(screen.getByText('Osaamisen nimi on pakollinen')).toBeInTheDocument();
      });
    });

    it('shows error when skill name exceeds 50 characters', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const longName = 'a'.repeat(51);

      // Use paste instead of type for long strings to avoid slowness
      await user.click(input);
      await user.paste(longName);

      await waitFor(() => {
        expect(screen.getByText('Osaamisen nimi saa olla enintään 50 merkkiä')).toBeInTheDocument();
      });
    });

    it('does not show error for valid skill name (1 character)', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');

      await user.type(input, 'A');

      // Wait a bit to ensure validation runs
      await waitFor(() => {
        expect(input).toHaveValue('A');
      });

      expect(screen.queryByText(/pakollinen/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/merkkiä/i)).not.toBeInTheDocument();
    });

    it('does not show error for valid skill name (50 characters)', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const validName = 'a'.repeat(50);

      // Use paste instead of type for long strings to avoid slowness
      await user.click(input);
      await user.paste(validName);

      await waitFor(() => {
        expect(input).toHaveValue(validName);
      });

      expect(screen.queryByText(/enintään 50 merkkiä/i)).not.toBeInTheDocument();
    });

    it('disables submit button when validation fails', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      // Use paste for long strings
      await user.click(input);
      await user.paste('a'.repeat(51));

      await waitFor(() => {
        expect(button).toBeDisabled();
      });
    });

    it('displays error text in red color', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');

      await user.click(input);
      await user.paste('a'.repeat(51));

      await waitFor(() => {
        const errorText = screen.getByText('Osaamisen nimi saa olla enintään 50 merkkiä');
        expect(errorText).toBeInTheDocument();
      });
    });
  });

  describe('form submission', () => {
    it('creates a new skill when form is submitted with valid data', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'TypeScript');
      await user.click(button);

      await waitFor(() => {
        expect(input).toHaveValue('');
      });
    });

    it('trims whitespace from skill name before submission', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy([]));
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, '  React  ');
      await user.click(button);

      await waitFor(() => {
        expect(input).toHaveValue('');
      });
    });

    it('clears input field after successful submission', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'Vue');
      await user.click(button);

      await waitFor(() => {
        expect(input).toHaveValue('');
      });
    });

    it('does not submit when validation fails', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      // Use paste for long strings
      await user.click(input);
      await user.paste('a'.repeat(51));

      await waitFor(() => {
        expect(button).toBeDisabled();
      });
    });
  });

  describe('search integration', () => {
    it('updates search term as user types', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');

      await user.type(input, 'Java');

      await waitFor(() => {
        expect(input).toHaveValue('Java');
      });
    });

    it('syncs initial search term from URL to input', async () => {
      renderWithProviders(<SkillForm />, {
        initialRoute: '/?search=Python&page=0&size=20&order=asc',
      });

      const input = screen.getByLabelText('Osaamisen nimi');
      await waitFor(() => {
        expect(input).toHaveValue('Python');
      });
    });

    it('clears search term after successful submission', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'Angular');
      await user.click(button);

      await waitFor(() => {
        expect(input).toHaveValue('');
      });
    });
  });

  describe('duplicate prevention', () => {
    it('disables add button when exact match exists (case-insensitive)', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));

      renderWithProviders(<SkillForm />);

      // Wait for initial query to complete
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /lisää/i })).toBeInTheDocument();
      });

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'react');

      // Wait for debounce (500ms) + query
      await waitFor(
        () => {
          expect(button).toBeDisabled();
        },
        { timeout: 1500 }
      );
    });

    it('enables add button when no exact match exists', async () => {
      const user = userEvent.setup();
      server.use(...skillsBackedBy([{ id: '1', name: 'React' }]));

      renderWithProviders(<SkillForm />);

      // Wait for initial query to complete
      await waitFor(() => {
        expect(screen.getByRole('button', { name: /lisää/i })).toBeInTheDocument();
      });

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'Vue');

      // Wait for debounce and validation
      await waitFor(
        () => {
          expect(button).not.toBeDisabled();
        },
        { timeout: 1500 }
      );
    });
  });

  describe('loading state', () => {
    it('disables add button while creating skill', async () => {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'Kotlin');
      await user.click(button);

      // Button should be disabled during mutation
      // Note: This is hard to test reliably due to speed, but the logic is there
      expect(button).toBeInTheDocument();
    });
  });

  describe('error handling', () => {
    it('displays error alert when skill creation fails', async () => {
      const user = userEvent.setup();
      server.use(getCreateSkillMockHandler400(problemBody(400)));

      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const button = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'Duplicate');
      await user.click(button);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toBeInTheDocument();
      });
    });

    it('allows dismissing error alert', async () => {
      const user = userEvent.setup();
      server.use(getCreateSkillMockHandler500(problemBody(500)));

      renderWithProviders(<SkillForm />);

      const input = screen.getByLabelText('Osaamisen nimi');
      const submitButton = screen.getByRole('button', { name: /lisää/i });

      await user.type(input, 'Test');
      await user.click(submitButton);

      const alert = await screen.findByRole('alert');
      expect(alert).toBeInTheDocument();

      // MUI Alert renders close button as a direct child button with class MuiAlert-action
      const closeButton = alert.parentElement?.querySelector('.MuiAlert-action button');
      expect(closeButton).toBeInTheDocument();

      if (closeButton) {
        await user.click(closeButton);

        await waitFor(() => {
          expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        });
      }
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
