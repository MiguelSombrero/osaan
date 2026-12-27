import { describe, it, expect, beforeEach, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/utils/renderWithProviders';
import Form from '../SkillForm';
import { SkillNotice, SkillNoticeProvider } from '../SkillNotice';
import { server } from '@/test/mocks/server';
import { skillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import {
  getCreateSkillMockHandler,
  getCreateSkillMockHandler400,
  getCreateSkillMockHandler401,
  getCreateSkillMockHandler409,
  getCreateSkillMockHandler500,
} from '@/api/generated/admin-skills/admin-skills.msw';
import { http, HttpResponse } from 'msw/http';
import { useGetSkills } from '@/api/generated/skills/skills';

// The form posts its outcomes to the page's one status area, rendered here beside it
const SkillForm = () => (
  <SkillNoticeProvider>
    <Form />
    <SkillNotice />
  </SkillNoticeProvider>
);

const fieldName = 'Hae tai lisää osaaminen';

describe('SkillForm', () => {
  beforeEach(() => {
    server.use(...skillsBackedBy([]));
  });

  // The field is the search too: emptying it to see every skill again is not a mistake
  it('does not scold an admin who clears the search, but refuses an empty name when Lisää is pressed', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const input = screen.getByLabelText(fieldName);

    await user.type(input, 'test');
    await user.clear(input);
    await user.tab();
    expect(screen.queryByText('Osaamisen nimi on pakollinen')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Osaamisen nimi on pakollinen');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Osaamisen nimi on pakollinen');
  });

  it('refuses a name of only spaces when Lisää is pressed', async () => {
    const posted = vi.fn();
    server.use(getCreateSkillMockHandler(() => {
      posted();
      return { id: '1', name: 'Java', source: 'ADMIN', approved: true };
    }));
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);

    await user.type(screen.getByLabelText(fieldName), '   ');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await screen.findByText('Osaamisen nimi on pakollinen')).toBeInTheDocument();
    expect(posted).not.toHaveBeenCalled();
  });

  it('counts the name as it is saved: 51 characters are refused, 50 between spaces accepted', async () => {
    const tooLong = 'Osaamisen nimi saa olla enintään 50 merkkiä';
    const posted = vi.fn();
    server.use(
      getCreateSkillMockHandler(async ({ request }) => {
        posted(await request.json());
        return { source: 'ADMIN' as const, approved: true, id: '1', name: 'a' };
      })
    );
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const input = screen.getByLabelText(fieldName);
    const button = screen.getByRole('button', { name: /lisää/i });

    // Paste: typing 50 characters one by one is slow
    await user.click(input);
    await user.paste(` ${'a'.repeat(51)} `);

    expect(await screen.findByText(tooLong)).toBeInTheDocument();
    expect(button).toBeDisabled();

    await user.clear(input);
    await user.paste(` ${'a'.repeat(50)} `);

    await waitFor(() => expect(button).toBeEnabled());
    await user.click(button);
    await waitFor(() => expect(posted).toHaveBeenCalledWith({ name: 'a'.repeat(50) }));
  });

  it('creates the trimmed skill and clears the input', async () => {
    const posted = vi.fn();
    server.use(
      getCreateSkillMockHandler(async ({ request }) => {
        posted(await request.json());
        return { source: 'ADMIN' as const, approved: true, id: '1', name: 'React' };
      })
    );
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const input = screen.getByLabelText(fieldName);

    await user.type(input, '  React  ');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    await waitFor(() => expect(input).toHaveValue(''));
    expect(posted).toHaveBeenCalledWith({ name: 'React' });
  });

  it('empties the field after a create, also when the page was opened with a search', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />, { initialRoute: '/?search=Python' });
    const input = await screen.findByDisplayValue('Python');

    await user.click(screen.getByRole('button', { name: /lisää/i }));

    await waitFor(() => expect(input).toHaveValue(''));
  });

  // A list that does not depend on the URL's search: only the create's invalidation refreshes it
  it('refreshes every skills list, not only the one for the typed search', async () => {
    const OtherList = () => {
      const { data } = useGetSkills({});
      return <p>{data?.skills?.map(skill => skill.name).join(', ') || 'none'}</p>;
    };
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <SkillForm />
        <OtherList />
      </>
    );
    await screen.findByText('none');

    await user.type(screen.getByLabelText(fieldName), 'Kotlin');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await screen.findByText('Kotlin')).toBeInTheDocument();
  });

  it('takes the last failure away once another create starts', async () => {
    let answer!: () => void;
    const answered = new Promise<void>(resolve => (answer = resolve));
    server.use(
      http.post('*/v1/admin/skills', () => problemResponse(500, 'server-error'), { once: true }),
      getCreateSkillMockHandler(async () => {
        await answered;
        return { source: 'ADMIN' as const, approved: true, id: '1', name: 'Test' };
      })
    );
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    await user.type(screen.getByLabelText(fieldName), 'Test');
    await user.click(screen.getByRole('button', { name: /lisää/i }));
    await screen.findByRole('alert');

    await user.click(screen.getByRole('button', { name: /lisää/i }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    answer();
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('lisättiin'));
  });

  it('syncs initial search term from URL to input', async () => {
    renderWithProviders(<SkillForm />, {
      initialRoute: '/?search=Python&page=0&size=20&order=asc',
    });

    expect(await screen.findByDisplayValue('Python')).toBe(screen.getByLabelText(fieldName));
  });

  it('announces the created skill in the status area that was there before', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();

    await user.type(screen.getByLabelText(fieldName), '  Kotlin ');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    await waitFor(() => expect(status).toHaveTextContent('Osaaminen “Kotlin” lisättiin.'));
  });

  it('takes the message away when the admin types again', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const input = screen.getByLabelText(fieldName);
    await user.type(input, 'Kotlin');
    await user.click(screen.getByRole('button', { name: /lisää/i }));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('lisättiin'));

    await user.type(input, 'S');

    expect(screen.getByRole('status')).toBeEmptyDOMElement();
  });

  it('shows a refused name at the field, which the field is described by, and keeps the input', async () => {
    server.use(getCreateSkillMockHandler409(problemBody(409)));
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const input = screen.getByLabelText(fieldName);

    await user.type(input, 'Kotlin');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Osaaminen on jo olemassa.');
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription('Osaaminen on jo olemassa.');
    expect(input).toHaveValue('Kotlin');

    await user.type(input, 'S');
    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
  });

  it('says which skill could not be added, away from the field, when the request fails', async () => {
    server.use(getCreateSkillMockHandler500(problemBody(500)));
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);
    const input = screen.getByLabelText(fieldName);

    await user.type(input, 'Test');
    await user.click(screen.getByRole('button', { name: /lisää/i }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Osaamisen “Test” lisäys epäonnistui.');
    expect(alert).toHaveTextContent('Palvelinvirhe. Yritä myöhemmin uudelleen.');
    expect(input).toBeValid();
    expect(input).toHaveValue('Test');
  });

  describe('alert texts', () => {
    async function submit(name: string) {
      const user = userEvent.setup();
      renderWithProviders(<SkillForm />);
      await user.type(screen.getByLabelText(fieldName), name);
      await user.click(screen.getByRole('button', { name: /lisää/i }));
      return screen.findByRole('alert');
    }

    it('says the skill already exists on a 409', async () => {
      server.use(getCreateSkillMockHandler409(problemBody(409)));

      expect(await submit('Kotlin')).toHaveTextContent('Osaaminen on jo olemassa.');
    });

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

  it('points to the suggested skills when the name is already waiting', async () => {
    server.use(
      http.post('*/v1/admin/skills', () =>
        HttpResponse.json(
          { type: 'urn:osaan:problem:skill-awaits-review', title: 'Conflict', status: 409 },
          { status: 409, headers: { 'Content-Type': 'application/problem+json' } }
        )
      )
    );
    const user = userEvent.setup();
    renderWithProviders(<SkillForm />);

    await user.type(screen.getByLabelText(fieldName), 'Rust');
    await user.click(screen.getByRole('button', { name: 'Lisää' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Osaaminen odottaa jo päätöstä.');
    expect(within(alert).getByRole('link', { name: 'Ehdotetut osaamiset' })).toHaveAttribute(
      'href',
      '/suggested-skills'
    );
  });
});
