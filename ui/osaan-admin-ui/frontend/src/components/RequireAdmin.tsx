import { Button } from '@mui/material';
import { PropsWithChildren, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { login, useAuth, useIsAdmin } from '../hooks/useAuth';
import NotFoundPage from '../pages/NotFoundPage';
import { ApiErrorAlert } from './ApiErrorAlert';
import { Loading } from './Loading';

/**
 * Shows its children to an admin. A signed-in user without the ADMIN role gets the 404 page, as
 * the backend answers them 404: they must not learn that the pages exist.
 */
export function RequireAdmin({ children }: PropsWithChildren) {
  const { t } = useTranslation();
  const { data, error, isLoading, isFetching, refetch } = useAuth();
  const isAdmin = useIsAdmin();

  const signedOut = !!data && !data.authenticated && !data.authDisabled;
  useEffect(() => {
    if (signedOut) login();
  }, [signedOut]);

  if (isLoading) return <Loading />;

  if (error) {
    return (
      <>
        <ApiErrorAlert error={error} />
        <Button variant="outlined" disabled={isFetching} onClick={() => refetch()}>
          {t('retry')}
        </Button>
      </>
    );
  }

  if (signedOut) return null;

  return isAdmin ? <>{children}</> : <NotFoundPage />;
}
