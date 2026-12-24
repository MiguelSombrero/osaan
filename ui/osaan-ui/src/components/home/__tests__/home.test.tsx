import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGetRecentRatingsMockHandler,
} from '@/api/generated/competences/competences.msw';
import { getGetSubscriptionsMockHandler } from '@/api/generated/subscriptions/subscriptions.msw';
import { Home } from '@/components/home/home';
import { authClient } from '@/lib/auth/client';
import { server } from '@/test/mocks/server';
import { renderWithProviders } from '@/test/renderWithProviders';

const session = vi.hoisted(() => ({
  current: { data: null as unknown, isPending: false },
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
  createdAt: '2026-01-01T00:00:00Z',
};

const match = (id: string) => ({ id, firstName: 'A', lastName: 'B', skills: [] });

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
    server.use(getGetRecentRatingsMockHandler([jari]), getGetSubscriptionsMockHandler([javaSubscription]));
  });

  afterEach(() => vi.unstubAllGlobals());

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

    const update = await main().findByRole('listitem');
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

  it('shows a manager each subscription with how many match it, as a link to it in Find talent', async () => {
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
        const first = match('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1');
        return HttpResponse.json(
          searchParams.get('condition')?.startsWith(javaCondition.skillId) ? [first, match('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2')] : [first]
        );
      })
    );
    answerManagerAccess(true);
    renderHome();

    const java = await main().findByRole('link', { name: /java.*vähintään taso 4.*2 osumaa/ });
    const kafka = await main().findByRole('link', { name: /kafka.*vähintään taso 3.*1 osuma$/ });

    expect(java).toHaveAttribute('href', `/manager?subscription=${javaSubscription.id}`);
    expect(kafka).toHaveAttribute('href', `/manager?subscription=${kafkaSubscription.id}`);
    expect(searched.sort()).toEqual(
      [`?condition=${javaCondition.skillId}%3A4`, `?condition=${kafkaCondition.skillId}%3A3`].sort()
    );
    // On a wide screen the updates are read first, as they are on the left
    expect(main().getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Kollegoiden viimeisimmät päivitykset',
      'Tilauksesi',
    ]);
    expect(main().getByRole('link', { name: 'Hallitse tilauksia' })).toHaveAttribute('href', '/manager');
    expect(main().getByRole('link', { name: 'Etsi osaajia' })).toHaveAttribute('href', '/manager');
    expect(main().queryByText('Sinulla ei ole vielä tilauksia.')).not.toBeInTheDocument();
    expect(main().queryByRole('alert')).not.toBeInTheDocument();
  });

  // The phone reads in the order it shows: the short list of subscriptions before the updates
  it('puts a manager’s subscriptions first on a phone', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    answerManagerAccess(true);
    renderHome();

    await main().findByRole('heading', { name: 'Tilauksesi' });

    expect(main().getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)).toEqual([
      'Tilauksesi',
      'Kollegoiden viimeisimmät päivitykset',
    ]);
  });

  it('does not tell a manager nobody matches when the matches cannot be read', async () => {
    server.use(http.get('*/api/employees/search', () => HttpResponse.json({}, { status: 500 })));
    answerManagerAccess(true);
    renderHome();

    const row = await main().findByRole('link', { name: /java.*osumia ei saatu/ });

    expect(row).not.toHaveTextContent('0 osumaa');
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

    expect(await main().findByRole('link', { name: /java.*vähintään taso 4/ })).toBeInTheDocument();
    expect(await main().findByText('Jari Mäkinen')).toBeInTheDocument();
  });

  it('offers no sign-in while the session of someone with a session cookie is loading', () => {
    session.current = { data: null, isPending: true };
    renderHome(true);

    expect(screen.queryByRole('button', { name: /kirjaudu/i })).not.toBeInTheDocument();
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
