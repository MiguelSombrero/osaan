import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGetProfileMockHandler,
  getGetRecentRatingsMockHandler,
} from '@/api/generated/competences/competences.msw';
import { getListProjectsMockHandler } from '@/api/generated/projects/projects.msw';
import { getGetSubscriptionsMockHandler } from '@/api/generated/subscriptions/subscriptions.msw';
import { Home } from '@/components/home/home';
import { authClient } from '@/lib/auth/client';
import { server } from '@/test/mocks/server';
import { renderWithProviders } from '@/test/renderWithProviders';

const session = vi.hoisted(() => ({
  current: { data: null, isPending: false } as { data: unknown; isPending: boolean; error?: { status: number } },
}));

vi.mock('@/lib/auth/client', () => ({
  authClient: {
    useSession: () => session.current,
    signIn: { social: vi.fn() },
    signOut: vi.fn(async () => ({ error: null })),
  },
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
}));

const mikko = {
  data: { user: { id: 'mikko', name: 'Mikko Virtanen', email: 'mikko.virtanen@example.com' } },
  isPending: false,
};

const jari = {
  employeeId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
  firstName: 'Jari',
  lastName: 'Mäkinen',
  skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
  skillName: 'java',
  rating: 4,
  ratedAt: '2026-01-05T09:00:00Z',
};

const javaSubscription = {
  id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  conditions: [{ skillId: jari.skillId, skillName: 'java', minRating: 4 }],
  email: 'mikko.virtanen@example.com',
  userId: 'owner',
  createdAt: '2026-01-01T00:00:00Z',
};

const match = (number: number, firstName = 'A') => ({
  id: `eeeeeeee-eeee-4eee-8eee-eeeeeeeeee${String(number).padStart(2, '0')}`,
  firstName,
  lastName: 'Niemi',
  score: 1,
  skills: [{ skillId: jari.skillId, skillName: 'java', rating: 4 }],
});

const skills = (...ratings: [string, number][]) =>
  ratings.map(([skillName, rating], index) => ({
    id: `cccccccc-cccc-4ccc-8ccc-cccccccccc${String(index).padStart(2, '0')}`,
    skillName,
    approved: true,
    rating,
  }));
const profile = (competences: ReturnType<typeof skills>) => ({ employee: { id: jari.employeeId, firstName: 'Jari', lastName: 'Mäkinen', email: 'jari@example.com' }, competences });

const project = {
  id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  name: 'Uudistus',
  memberCount: 1,
  members: [{ employeeId: jari.employeeId, firstName: 'Jari', lastName: 'Mäkinen', allocation: 80 }],
};

const competenceInvitation = () => main().queryByRole('heading', { name: 'Luo osaamisprofiili' });
const projectInvitation = () => main().queryByRole('heading', { name: 'Luo ensimmäinen projektisi' });
/** The page below the greeting appears once everything it shows is known */
const loaded = () => main().findByRole('heading', { name: 'Kollegoiden viimeisimmät päivitykset' });

/** Answers the manager check; the promise resolves once the page has had the answer */
function answerManagerAccess(isManager: boolean): () => Promise<void> {
  const answered = vi.fn();
  server.use(
    http.get('*/api/auth/manager', () => {
      answered();
      return HttpResponse.json({ isManager });
    })
  );
  return async () => {
    await waitFor(() => expect(answered).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
  };
}

const renderHome = (hasSessionCookie = true) => renderWithProviders(<Home hasSessionCookie={hasSessionCookie} />);

const main = () => within(screen.getByRole('main'));

describe('Home', () => {
  beforeEach(() => {
    session.current = mikko;
    server.use(
      getGetRecentRatingsMockHandler([jari]),
      getGetSubscriptionsMockHandler([javaSubscription]),
      getGetProfileMockHandler(profile(skills(['java', 4]))),
      getListProjectsMockHandler([project]),
      http.get('*/api/employees/search', () => HttpResponse.json([match(1)]))
    );
  });

  it('hides account controls on a session failure', () => {
    session.current = { data: null, isPending: false, error: { status: 503 } };
    renderHome();
    expect(screen.getByRole('heading', { name: 'Palvelu ei vastaa' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Yritä uudelleen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kirjaudu sisään' })).not.toBeInTheDocument();
  });

  it('shows a plain user colleagues’ updates and asks for no subscriptions', async () => {
    const requested: string[] = [];
    server.use(
      http.get('*/api/subscriptions', ({ request }) => {
        requested.push(request.url);
        return HttpResponse.json([], { status: 404 });
      })
    );
    const answered = answerManagerAccess(false);
    renderHome();

    await answered();
    await loaded();

    const update = within(main().getByRole('region', { name: 'Kollegoiden viimeisimmät päivitykset' })).getByRole('listitem');
    expect(update).toHaveTextContent('Jari Mäkinen päivitti osaamisen java');
    expect(update).toHaveTextContent('Edistynyt');
    expect(within(update).getByRole('link', { name: 'Jari Mäkinen' })).toHaveAttribute('href', `/profile/${jari.employeeId}`);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hei, Mikko!');
    expect(main().getByRole('link', { name: 'Hallitse osaamisiasi' })).toHaveAttribute('href', '/competences');
    expect(main().getByRole('heading', { name: 'Kollegoiden viimeisimmät päivitykset' })).toBeInTheDocument();
    expect(main().queryByRole('heading', { name: 'Tilauksesi' })).not.toBeInTheDocument();
    expect(main().queryByRole('link', { name: 'Etsi osaajia' })).not.toBeInTheDocument();
    expect(main().queryByText('Kukaan ei ole vielä päivittänyt osaamisiaan.')).not.toBeInTheDocument();
    expect(requested).toEqual([]);
  });

  it('shows a manager each subscription with who matches it, as a link to it in Find talent', async () => {
    const kafkaSubscription = {
      ...javaSubscription,
      id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
      conditions: [{ skillId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd9', skillName: 'kafka', minRating: 3 }],
    };
    const [javaCondition] = javaSubscription.conditions;
    const [kafkaCondition] = kafkaSubscription.conditions;
    const searched: string[] = [];
    server.use(
      getGetSubscriptionsMockHandler([javaSubscription, kafkaSubscription]),
      http.get('*/api/employees/search', ({ request }) => {
        const { search, searchParams } = new URL(request.url);
        searched.push(search);
        return HttpResponse.json(searchParams.get('condition')?.startsWith(javaCondition.skillId) ? [match(1, 'Sari'), match(2, 'Timo')] : []);
      })
    );
    answerManagerAccess(true);
    renderHome();

    const java = await main().findByRole('link', { name: /Avaa haku: 2 osaajaa.*java.*vähintään taso 4/ });
    const kafka = await main().findByRole('link', { name: /Avaa haku: 0 osaajaa.*kafka.*vähintään taso 3/ });

    expect(java).toHaveAttribute('href', `/manager?subscription=${javaSubscription.id}`);
    expect(kafka).toHaveAttribute('href', `/manager?subscription=${kafkaSubscription.id}`);
    expect(searched.sort()).toEqual(
      [`?condition=${javaCondition.skillId}%3A4`, `?condition=${kafkaCondition.skillId}%3A3`].sort()
    );
    expect(main().queryByRole('link', { name: /muu(ta)? osaaja/ })).not.toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Sari Niemi' })).toHaveAttribute('href', `/profile/${match(1).id}`);
    expect(main().getByText('Ei vielä yhtään osaajaa. Saat sähköpostin, kun joku löytyy.')).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Hallitse tilauksia' })).toHaveAttribute('href', '/manager');
    expect(main().getByRole('link', { name: 'Etsi osaajia' })).toHaveAttribute('href', '/manager');
    expect(main().queryByText('Sinulla ei ole vielä tilauksia.')).not.toBeInTheDocument();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows five of a subscription’s matches, and the number of the rest', async () => {
    server.use(
      http.get('*/api/employees/search', () =>
        HttpResponse.json(['Aa', 'Bb', 'Cc', 'Dd', 'Ee', 'Ff', 'Gg'].map((name, index) => match(index + 1, name)))
      )
    );
    answerManagerAccess(true);
    renderHome();

    const rest = await main().findByRole('link', { name: '2 muuta osaajaa' });

    expect(rest).toHaveTextContent('+2');
    expect(rest).toHaveAttribute('href', `/manager?subscription=${javaSubscription.id}`);
    expect(main().getByRole('link', { name: 'Ee Niemi' })).toBeInTheDocument();
    expect(main().queryByRole('link', { name: 'Ff Niemi' })).not.toBeInTheDocument();
  });

  it('shows the five strongest of the user’s skills, strongest first', async () => {
    server.use(getGetProfileMockHandler(profile(skills(['a', 2], ['b', 5], ['c', 3], ['d', 4], ['e', 5], ['f', 1]))));
    answerManagerAccess(false);
    renderHome();
    await loaded();

    const rows = within(main().getByRole('region', { name: 'Vahvimmat osaamisesi' })).getAllByRole('listitem');

    expect(rows.map((row) => row.textContent?.charAt(0))).toEqual(['b', 'e', 'd', 'c', 'a']);
  });

  it('shows a manager the allocation of each project member', async () => {
    answerManagerAccess(true);
    renderHome();
    await loaded();

    const projects = within(main().getByRole('region', { name: 'Omat projektit' }));

    expect(projects.getByRole('link', { name: 'Uudistus' })).toHaveAttribute('href', `/projects/${project.id}`);
    expect(projects.getByRole('listitem', { name: /Jari Mäkinen/ })).toHaveTextContent('80 %');
  });

  it('lists a manager’s projects by name, and says when one has nobody', async () => {
    const empty = { ...project, id: 'ffffffff-ffff-4fff-8fff-fffffffffff1', name: 'Aloitus', memberCount: 0, members: [] };
    server.use(getListProjectsMockHandler([project, empty]));
    answerManagerAccess(true);
    renderHome();
    await loaded();

    const projects = within(main().getByRole('region', { name: 'Omat projektit' }));

    expect(projects.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual(['Aloitus', 'Uudistus']);
    expect(projects.getByText('Ei jäseniä')).toBeInTheDocument();
    expect(projects.getByRole('link', { name: 'Kaikki projektit' })).toHaveAttribute('href', '/projects');
  });

  it.each([
    ['a plain user', false],
    ['a manager', true],
    // An admin passes the manager check too (lib/auth/roles.ts)
    ['an admin', true],
  ])('invites %s without competences to create a profile', async (_who, isManager) => {
    server.use(getGetProfileMockHandler(profile([])));
    answerManagerAccess(isManager);
    renderHome();
    await loaded();

    expect(competenceInvitation()).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Luo osaamisprofiili' })).toHaveAttribute('href', '/competences');
    expect(main().queryByRole('region', { name: 'Vahvimmat osaamisesi' })).not.toBeInTheDocument();
    expect(projectInvitation()).not.toBeInTheDocument();
  });

  it('invites a manager without projects to create one', async () => {
    server.use(getListProjectsMockHandler([]));
    answerManagerAccess(true);
    renderHome();
    await loaded();

    expect(projectInvitation()).toBeInTheDocument();
    expect(main().getByRole('link', { name: 'Luo projekti' })).toHaveAttribute('href', '/projects');
    expect(main().queryByRole('region', { name: 'Omat projektit' })).not.toBeInTheDocument();
    expect(competenceInvitation()).not.toBeInTheDocument();
  });

  it('never invites a plain user to create a project', async () => {
    server.use(getListProjectsMockHandler([]));
    answerManagerAccess(false);
    renderHome();
    await loaded();

    expect(projectInvitation()).not.toBeInTheDocument();
  });

  it('puts the competence invitation before the project invitation', async () => {
    server.use(getGetProfileMockHandler(profile([])), getListProjectsMockHandler([]));
    answerManagerAccess(true);
    renderHome();
    await loaded();

    const headings = main().getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

    expect(headings.slice(0, 2)).toEqual(['Luo osaamisprofiili', 'Luo ensimmäinen projektisi']);
  });

  it('invites to nothing while loading', async () => {
    const forever = () => new Promise<never>(() => {});
    server.use(http.get('*/api/competences/me', forever), http.get('*/api/projects', forever));
    const answered = answerManagerAccess(true);
    renderHome();
    await answered();

    expect(main().getByRole('status')).toHaveTextContent('Ladataan…');
    expect(competenceInvitation()).not.toBeInTheDocument();
    expect(projectInvitation()).not.toBeInTheDocument();
  });

  it('invites to nothing when the profile and the projects could not be read', async () => {
    const user = userEvent.setup();
    const failed = () => HttpResponse.json({}, { status: 500 });
    server.use(http.get('*/api/competences/me', failed), http.get('*/api/projects', failed));
    answerManagerAccess(true);
    renderHome();
    await loaded();

    expect(main().getAllByRole('alert')).toHaveLength(2);
    expect(competenceInvitation()).not.toBeInTheDocument();
    expect(projectInvitation()).not.toBeInTheDocument();

    server.use(getGetProfileMockHandler(profile(skills(['java', 4]))), getListProjectsMockHandler([project]));
    for (const retry of main().getAllByRole('button', { name: 'Yritä uudelleen' })) await user.click(retry);

    expect(await within(await main().findByRole('region', { name: 'Vahvimmat osaamisesi' })).findByText('java')).toBeInTheDocument();
    expect(await main().findByRole('link', { name: 'Uudistus' })).toBeInTheDocument();
  });

  it('invites to nothing once a competence and a project exist', async () => {
    answerManagerAccess(true);
    renderHome();
    await loaded();

    expect(competenceInvitation()).not.toBeInTheDocument();
    expect(projectInvitation()).not.toBeInTheDocument();
  });

  it('does not tell a manager nobody matches when the matches cannot be read', async () => {
    server.use(http.get('*/api/employees/search', () => HttpResponse.json({}, { status: 500 })));
    answerManagerAccess(true);
    renderHome();

    const row = await main().findByRole('link', { name: /osaajia ei saatu.*java/ });

    expect(row).not.toHaveTextContent('0 osaajaa');
    expect(main().queryByText('Ei vielä yhtään osaajaa. Saat sähköpostin, kun joku löytyy.')).not.toBeInTheDocument();
  });

  it('says when there is nothing to show yet', async () => {
    server.use(getGetRecentRatingsMockHandler([]), getGetSubscriptionsMockHandler([]));
    answerManagerAccess(true);
    renderHome();

    expect(await main().findByText('Kukaan ei ole vielä päivittänyt osaamisiaan.')).toBeInTheDocument();
    expect(await main().findByText('Sinulla ei ole vielä tilauksia.')).toBeInTheDocument();
  });

  it('announces what could not be loaded, and loads it on retry', async () => {
    const user = userEvent.setup();
    const failed = () => HttpResponse.json({}, { status: 500 });
    server.use(http.get('*/api/competences/recent', failed), http.get('*/api/subscriptions', failed));
    answerManagerAccess(true);
    renderHome();

    await waitFor(() => expect(main().getAllByRole('alert')).toHaveLength(2));
    expect(main().getAllByRole('alert')[0]).toHaveTextContent('Palvelussa tapahtui virhe. Yritä hetken kuluttua uudelleen.');
    expect(main().queryByText('Kukaan ei ole vielä päivittänyt osaamisiaan.')).not.toBeInTheDocument();
    expect(main().queryByText('Sinulla ei ole vielä tilauksia.')).not.toBeInTheDocument();

    server.use(getGetRecentRatingsMockHandler([jari]), getGetSubscriptionsMockHandler([javaSubscription]));
    for (const retry of main().getAllByRole('button', { name: 'Yritä uudelleen' })) await user.click(retry);

    expect(await main().findByRole('link', { name: /Avaa haku.*java/ })).toBeInTheDocument();
    expect(await within(main().getByRole('region', { name: 'Kollegoiden viimeisimmät päivitykset' })).findByRole('link', { name: 'Jari Mäkinen' })).toBeInTheDocument();
  });

  it('offers no sign-in while the session of someone with a session cookie is loading', () => {
    session.current = { data: null, isPending: true };
    renderHome(true);

    expect(screen.queryByRole('button', { name: /kirjaudu/i })).not.toBeInTheDocument();
    expect(main().getByRole('heading', { name: 'Etusivu' })).toBeInTheDocument();
    expect(main().getByRole('status')).toBeInTheDocument();
  });

  // The server sends this, so a signed-out visitor sees what Osaan is at once
  it('signs a visitor in and back to home', async () => {
    const user = userEvent.setup();
    session.current = { data: null, isPending: false };
    renderHome(false);

    await user.click(main().getByRole('button', { name: 'Kirjaudu sisään' }));

    expect(authClient.signIn.social).toHaveBeenCalledWith({ provider: 'keycloak', callbackURL: '/' });
  });

  it('shows a visitor without a session cookie the sign-in offer while loading', () => {
    session.current = { data: null, isPending: true };
    renderHome(false);

    expect(main().getByRole('button', { name: 'Kirjaudu sisään' })).toBeInTheDocument();
  });
});
