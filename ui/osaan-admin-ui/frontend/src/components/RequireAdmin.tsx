import { Button } from '@mui/material';
import { PropsWithChildren, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { login, useAuth, useIsAdmin } from '../hooks/useAuth';
import NotFoundPage from '../pages/NotFoundPage';
import { Loading } from './Loading';
import { StatusPage } from './StatusPage';

/**
 * Shows its children to an admin. A signed-in user without the ADMIN role gets the 404 page, as
 * the backend answers them 404: they must not learn that the pages exist.
 */
export function RequireAdmin({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const { data, error, isLoading, isFetching, refetch } = useAuth();
  const isAdmin = useIsAdmin();

  const signedOut = !!data && !data.authenticated && !data.authDisabled;
  // The admin backend sends the browser here when a sign-in callback fails
  const [searchParams] = useSearchParams();
  const signInFailed = searchParams.get('signin') === 'failed';
  useEffect(() => {
    // Not after a failure: signing in by itself could loop
    if (signedOut && !signInFailed) login();
  }, [signedOut, signInFailed]);

  if (isLoading) return <Loading />;

  if (error) {
    // aria-disabled, not disabled: pressing the button must not drop the focus it is pressed on
    return (
      <StatusPage
        icon="plug"
        title={t('sessionCheckFailed.title')}
        actions={
          <Button
            variant="contained"
            size="large"
            aria-disabled={isFetching}
            onClick={() => !isFetching && refetch()}
            sx={{
              '&[aria-disabled=true]': {
                backgroundColor: 'action.disabledBackground',
                color: 'text.disabled',
                cursor: 'not-allowed',
              },
            }}
          >
            {t('retry')}
          </Button>
        }
      >
        {t('sessionCheckFailed.text')}
      </StatusPage>
    );
  }

  if (signedOut) {
    if (!signInFailed) return null;
    // A link: it goes to the backend, and nothing signs in until the user follows it
    return (
      <StatusPage
        icon="key"
        title={t('signInFailed.title')}
        actions={
          <Button href="/api/login" variant="contained" size="large">
            {t('login')}
          </Button>
        }
      >
        {t('signInFailed.text')}
      </StatusPage>
    );
  }

  return isAdmin ? <>{children}</> : <NotFoundPage />;
}
