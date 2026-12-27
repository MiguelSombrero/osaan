import { describe, it, expect } from 'vitest';
import { http, HttpResponse } from 'msw/http';
import {
  renderWithProviders,
  screen,
  userEvent,
  waitFor,
  within,
} from '@/test/utils/renderWithProviders';
import { server } from '@/test/mocks/server';
import { waitingSkillsBackedBy } from '@/test/mocks/data';
import { problemBody, problemResponse } from '@/test/mocks/problem';
import { getApproveSkillMockHandler409 } from '@/api/generated/admin-skills/admin-skills.msw';
import SuggestedSkillsPage from '../SuggestedSkillsPage';

const waiting = [
  { source: 'USER' as const, approved: false, id: '1', name: 'figma', addedAt: '2026-12-02T10:00:00Z' },
  { source: 'USER' as const, approved: false, id: '2', name: 'svelte', addedAt: '2026-12-09T10:00:00Z' },
  { source: 'USER' as const, approved: false, id: '3', name: 'rust', addedAt: '2026-12-11T10:00:00Z' },
];

function setup(
  skills: Parameters<typeof waitingSkillsBackedBy>[0] = waiting,
  route = '/suggested-skills'
) {
  const requests: Parameters<typeof waitingSkillsBackedBy>[1] = [];
  server.use(...waitingSkillsBackedBy(skills, requests));
  const user = userEvent.setup();
  renderWithProviders(<SuggestedSkillsPage />, { initialRoute: route });
  return { user, requests };
}

const row = async (name: string) =>
  (await screen.findByText(name, { selector: 'li *' })).closest('li')!;
const gone = (name: string) =>
  waitFor(() => expect(screen.queryByText(name, { selector: 'li *' })).not.toBeInTheDocument());

// A dialog that closes is still in the page while it fades out: give it the time to go
const staysOpen = () =>
  expect(
    waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 500 })
  ).rejects.toThrow();

describe('SuggestedSkillsPage', () => {
  it('lists each waiting skill with the date it was added, and without one if there is none', async () => {
    setup([waiting[0], { source: 'USER' as const, approved: false, addedAt: '2026-12-01T10:00:00Z', id: '9', name: 'go' }]);

    expect(await row('figma')).toHaveTextContent('2.12.2026');
    expect(await row('go')).not.toHaveTextContent('Lisätty');
  });

  it('approves a name as it is with one click, announces it and focuses the next skill', async () => {
    const { user, requests } = setup();

    await user.click(await screen.findByRole('button', { name: 'Hyväksy svelte' }));

    await gone('svelte');
    expect(requests).toEqual([{ decision: 'approval', id: '2' }]);
    expect(screen.getByRole('status')).toHaveTextContent('Osaaminen “svelte” hyväksyttiin.');
    await waitFor(async () => expect(await row('rust')).toHaveFocus());
  });

  it('edits the name in a dialog and approves it under the new one', async () => {
    const { user, requests } = setup();

    await user.click(await screen.findByRole('button', { name: 'Muokkaa figma' }));
    const dialog = screen.getByRole('dialog', { name: 'Muokkaa nimeä ja hyväksy' });
    const field = within(dialog).getByRole('textbox', { name: 'Osaamisen nimi' });
    expect(field).toHaveValue('figma');
    await user.clear(field);
    await user.type(field, '  Figma design ');
    await user.click(within(dialog).getByRole('button', { name: 'Hyväksy tällä nimellä' }));

    await gone('figma');
    expect(requests).toEqual([{ decision: 'approval', id: '1', name: 'Figma design' }]);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Osaaminen “figma design” hyväksyttiin.')
    );
  });

  it('does not send an empty or too long name', async () => {
    const { user, requests } = setup();

    await user.click(await screen.findByRole('button', { name: 'Muokkaa figma' }));
    const field = screen.getByRole('textbox', { name: 'Osaamisen nimi' });
    await user.clear(field);
    await user.keyboard('{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('Osaamisen nimi on pakollinen');
    await user.type(field, 'x'.repeat(51));
    await user.keyboard('{Enter}');
    expect(screen.getByRole('alert')).toHaveTextContent('enintään 50 merkkiä');
    expect(requests).toEqual([]);
    // Fifty is still a name
    await user.type(field, '{Backspace}{Enter}', {
      initialSelectionStart: 51,
      initialSelectionEnd: 51,
    });
    await waitFor(() => expect(requests).toHaveLength(1));
  });

  it('keeps the dialog and what was typed when the name is taken, and says so', async () => {
    const { user } = setup();
    server.use(getApproveSkillMockHandler409(problemBody(409)));

    await user.click(await screen.findByRole('button', { name: 'Muokkaa figma' }));
    const field = screen.getByRole('textbox', { name: 'Osaamisen nimi' });
    await user.clear(field);
    await user.type(field, 'java{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent('Nimi “java” on jo käytössä.');
    expect(field).toHaveValue('java');
    expect(field).toHaveAccessibleDescription(/on jo käytössä/);
  });

  it('asks before rejecting, saying the skill is removed from all employees', async () => {
    const { user, requests } = setup();

    await user.click(await screen.findByRole('button', { name: 'Hylkää figma' }));
    const dialog = screen.getByRole('dialog', { name: 'Hylätäänkö osaaminen?' });
    expect(dialog).toHaveTextContent('poistetaan kaikilta työntekijöiltä');
    await user.click(within(dialog).getByRole('button', { name: 'Peruuta' }));
    expect(requests).toEqual([]);

    await user.click(await screen.findByRole('button', { name: 'Hylkää figma' }));
    await user.click(screen.getByRole('button', { name: 'Hylkää “figma”' }));

    await gone('figma');
    expect(requests).toEqual([{ decision: 'rejection', id: '1' }]);
    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent(
        'Osaaminen “figma” hylättiin ja poistettiin kaikilta työntekijöiltä.'
      )
    );
    await waitFor(async () => expect(await row('svelte')).toHaveFocus());
  });

  // The other admin's decision: the list is fetched again, without the skill
  it.each([
    {
      decision: 'approving, after another admin approved it',
      status: 409,
      type: 'urn:osaan:problem:skill-already-approved',
      click: ['Hyväksy figma'],
      message: 'Toinen ylläpitäjä ehti jo hyväksyä osaamisen “figma”.',
    },
    {
      decision: 'approving, after another admin rejected it',
      status: 404,
      type: undefined,
      click: ['Hyväksy figma'],
      message: 'Toinen ylläpitäjä ehti jo hylätä osaamisen “figma”.',
    },
    {
      decision: 'rejecting, after another admin approved it',
      status: 409,
      type: 'urn:osaan:problem:skill-already-approved',
      click: ['Hylkää figma', 'Hylkää “figma”'],
      message: 'Toinen ylläpitäjä ehti jo hyväksyä osaamisen “figma”.',
    },
  ])('explains $decision', async ({ status, type, click, message }) => {
    const { user } = setup();
    await row('figma');
    server.use(
      // The backend's own type, which the generated handlers do not take
      http.post('*/v1/admin/skills/:skillId/:decision', () => {
        server.use(...waitingSkillsBackedBy(waiting.slice(1)));
        return HttpResponse.json(
          { ...(type && { type }), title: 'Error', status },
          { status, headers: { 'Content-Type': 'application/problem+json' } }
        );
      })
    );

    for (const name of click) await user.click(await screen.findByRole('button', { name }));

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    await gone('figma');
  });

  it('names the skill and keeps it when the request fails', async () => {
    const { user } = setup();
    await row('figma');
    server.use(http.post('*/v1/admin/skills/:skillId/approval', () => problemResponse(500)));

    await user.click(screen.getByRole('button', { name: 'Hyväksy figma' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Osaamisen “figma” hyväksyminen epäonnistui.');
    expect(alert).toHaveTextContent('Palvelinvirhe');
    expect(await row('figma')).toBeInTheDocument();
  });

  it('keeps a failed rejection in the confirmation, to try again', async () => {
    const { user } = setup();
    await row('figma');
    server.use(http.post('*/v1/admin/skills/:skillId/rejection', () => HttpResponse.error()));

    await user.click(screen.getByRole('button', { name: 'Hylkää figma' }));
    await user.click(screen.getByRole('button', { name: 'Hylkää “figma”' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Osaamisen “figma” hylkääminen epäonnistui.'
    );
    await staysOpen();
  });

  it('goes back a page after the last skill on it is decided', async () => {
    const skills = Array.from({ length: 11 }, (_, i) => ({
      source: 'USER' as const, approved: false, id: String(i),
      name: `skill ${String(i).padStart(2, '0')}`,
      addedAt: '2026-12-02T10:00:00Z',
    }));
    const { user } = setup(skills, '/suggested-skills?size=10&page=1');

    const last = await screen.findByRole('button', { name: 'Hyväksy skill 10' });
    expect(screen.queryByRole('button', { name: 'Hyväksy skill 09' })).not.toBeInTheDocument();
    await user.click(last);

    expect(await screen.findByRole('button', { name: 'Hyväksy skill 09' })).toBeInTheDocument();
    await waitFor(async () => expect(await row('skill 09')).toHaveFocus());
  });

  // The list shows its spinner while it moves back, which must not take the dialog with it
  it('announces the rejection of the last skill on a page', async () => {
    const skills = Array.from({ length: 11 }, (_, i) => ({ source: 'USER' as const, approved: false, addedAt: '2026-12-01T10:00:00Z', id: String(i), name: `skill ${i}` }));
    const { user } = setup(skills, '/suggested-skills?size=10&page=1');

    await user.click(await screen.findByRole('button', { name: 'Hylkää skill 10' }));
    await user.click(screen.getByRole('button', { name: 'Hylkää “skill 10”' }));

    await waitFor(() =>
      expect(screen.getByRole('status')).toHaveTextContent('Osaaminen “skill 10” hylättiin')
    );
  });

  it('keeps the outcome of a save that is typed over while it runs', async () => {
    const { user } = setup();
    let answer = () => {};
    server.use(
      http.post('*/v1/admin/skills/:skillId/approval', async () => {
        await new Promise<void>(resolve => (answer = resolve));
        return HttpResponse.json({ source: 'ADMIN' as const, addedAt: '2026-12-01T10:00:00Z', id: '1', name: 'figma 2', approved: true });
      })
    );

    await user.click(await screen.findByRole('button', { name: 'Muokkaa figma' }));
    const field = screen.getByRole('textbox', { name: 'Osaamisen nimi' });
    await user.type(field, 'figma 2{Enter}');
    await user.type(field, 'x');
    await user.keyboard('{Escape}');
    await staysOpen();
    answer();

    await waitFor(() =>
      expect(screen.getByRole('status', { hidden: true })).toHaveTextContent('“figma 2”')
    );
  });

  it.each([
    { status: 400, message: 'Tarkista syöttämäsi tiedot' },
    { status: 500, message: 'Osaamisen “figma” hyväksyminen epäonnistui.' },
  ])(
    'says in the dialog why an edited name was not saved ($status)',
    async ({ status, message }) => {
      const { user } = setup();
      server.use(http.post('*/v1/admin/skills/:skillId/approval', () => problemResponse(status)));

      await user.click(await screen.findByRole('button', { name: 'Muokkaa figma' }));
      await user.type(screen.getByRole('textbox', { name: 'Osaamisen nimi' }), 'figma 2{Enter}');

      expect(await screen.findByRole('alert')).toHaveTextContent(message);
      await staysOpen();
    }
  );

  it('sends a decision once, and keeps the confirmation open until it is answered', async () => {
    const { user } = setup();
    let sent = 0;
    server.use(
      http.post('*/v1/admin/skills/:skillId/:decision', () => {
        sent++;
        return new Promise<never>(() => {});
      })
    );

    const approve = await screen.findByRole('button', { name: 'Hyväksy figma' });
    await user.click(approve);
    await user.click(approve);
    await user.click(screen.getByRole('button', { name: 'Hylkää figma' }));
    await user.click(screen.getByRole('button', { name: 'Hylkää “figma”' }));
    await user.keyboard('{Escape}');

    await staysOpen();
    expect(sent).toBe(2);
  });

  it('forgets a failed rejection once the confirmation is closed', async () => {
    const { user } = setup();
    server.use(http.post('*/v1/admin/skills/:skillId/rejection', () => problemResponse(500)));

    await user.click(await screen.findByRole('button', { name: 'Hylkää figma' }));
    await user.click(screen.getByRole('button', { name: 'Hylkää “figma”' }));
    await screen.findByRole('alert');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Hylkää svelte' }));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says that the list could not be loaded', async () => {
    server.use(http.get('*/v1/admin/skills/waiting', () => problemResponse(500)));

    renderWithProviders(<SuggestedSkillsPage />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Palvelinvirhe');
  });

  it('says there is nothing to decide, and focuses that after the last one', async () => {
    const { user } = setup([waiting[0]]);

    await user.click(await screen.findByRole('button', { name: 'Hyväksy figma' }));

    await waitFor(() => expect(screen.getByText('Ei päätöstä odottavia osaamisia.')).toHaveFocus());
  });
});
