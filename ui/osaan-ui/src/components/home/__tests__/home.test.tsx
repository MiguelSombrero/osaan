import { act, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getGetRecentRatingsMockHandler,
} from '@/api/generated/competences/competences.msw';
import { getGetSubscriptionsMockHandler } from '@/api/generated/subscriptions/subscriptions.msw';
import { Home } from '@/components/home/home';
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

const javaWatch = {
  id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
  skillId: jari.skillId,
  skillName: 'java',
  rating: 4,
  email: 'mikko.virtanen@example.com',
  createdAt: '2026-01-01T00:00:00Z',
};

const match = (id: string) => ({ id, firstName: 'A', lastName: 'B', matchedSkills: [] });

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
    server.use(getGetRecentRatingsMockHandler([jari]), getGetSubscriptionsMockHandler([javaWatch]));
  });

  it('shows a plain user colleagues’ updates and asks for no watches', async () => {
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
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Hei, Mikko!');
    expect(main().getByRole('link', { name: 'Hallitse osaamisiasi' })).toHaveAttribute('href', '/competences');
    expect(main().queryByRole('heading', { name: 'Tilauksesi' })).not.toBeInTheDocument();
    expect(requested).toEqual([]);
  });

  it('shows a manager each watch with how many match it, as a link to Subscriptions', async () => {
    const searched: string[] = [];
    server.use(
      http.get('*/api/employees/search', ({ request }) => {
        searched.push(new URL(request.url).search);
        return HttpResponse.json([match('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1'), match('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2')]);
      })
    );
    answerManagerAccess(true);
    renderHome();

    const row = await main().findByRole('link', { name: /java.*vähintään taso 4.*2 osumaa/ });

    expect(row).toHaveAttribute('href', '/subscriptions');
    expect(searched).toEqual(['?skillName=java&minRating=4']);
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

  it('announces that the updates could not be loaded', async () => {
    server.use(http.get('*/api/competences/recent', () => HttpResponse.json({}, { status: 500 })));
    answerManagerAccess(false);
    renderHome();

    await waitFor(() =>
      expect(main().getByRole('alert')).toHaveTextContent('Palvelussa tapahtui virhe. Yritä hetken kuluttua uudelleen.')
    );
  });

  it('offers no sign-in while the session of someone with a session cookie is loading', () => {
    session.current = { data: null, isPending: true };
    renderHome(true);

    expect(screen.queryByRole('button', { name: /kirjaudu/i })).not.toBeInTheDocument();
    expect(main().getByRole('status')).toBeInTheDocument();
  });

  // The server sends this, so a signed-out visitor sees what Osaan is at once
  it('shows a visitor without a session cookie the sign-in offer while loading', () => {
    session.current = { data: null, isPending: true };
    renderHome(false);

    expect(main().getByRole('button', { name: 'Kirjaudu sisään' })).toBeInTheDocument();
  });
});
