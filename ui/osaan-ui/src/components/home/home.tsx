'use client';

import { useTranslation } from 'react-i18next';
import { AuthUnavailable } from '@/components/auth-unavailable';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { Spinner } from '@/components/ui/spinner';
import { useAppSession } from '@/hooks/use-app-session';
import { Landing } from './landing';
import { SignedInHome } from './signed-in-home';

/** `hasSessionCookie`: the browser may be signed in, so the sign-in offer waits for the answer */
function Home({ hasSessionCookie }: { hasSessionCookie: boolean }) {
  const { t } = useTranslation();
  const { status, isAuthenticated, isLoading } = useAppSession();

  if (status === 'unavailable') return <AuthUnavailable />;
  if (isAuthenticated) return <SignedInHome />;
  if (!isLoading || !hasSessionCookie) return <Landing />;
  return (
    <AppShell header={<PageHeader title={t('home')} />}>
      <Spinner />
    </AppShell>
  );
}

export { Home };
