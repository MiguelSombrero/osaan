import { Button } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { StatusPage } from '../components/StatusPage';
import { useIsAdmin } from '../hooks/useAuth';

/**
 * What a route that does not exist, or that the user may not know exists, shows. An admin is sent
 * back to Skills. Anyone else gets sign-out only and no word of what is behind the role: the
 * backend answers them 404 on every route too.
 */
export default function NotFoundPage() {
  const { t } = useTranslation();
  const isAdmin = useIsAdmin();

  return (
    <StatusPage
      icon="search"
      tone="info"
      title={t('pageNotFound.title')}
      actions={
        isAdmin ? (
          <Button component={Link} to="/skills" variant="contained" size="large">
            {t('pageNotFound.back')}
          </Button>
        ) : (
          <Button href="/api/logout" variant="contained" size="large">
            {t('logout')}
          </Button>
        )
      }
    >
      {isAdmin ? t('pageNotFound.adminText') : t('pageNotFound.text')}
    </StatusPage>
  );
}
