import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader';

/** What a route that does not exist, or that the user may not know exists, shows. */
export default function NotFoundPage() {
  const { t } = useTranslation();

  return <PageHeader title={t('pageNotFound.title')} description={t('pageNotFound.text')} />;
}
