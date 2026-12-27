'use client';

import { useTranslation } from 'react-i18next';
import { StatusPage } from '@/components/status-page';
import { Button } from '@/components/ui/button';

export default function ErrorPage({ retry }: { retry: () => void }) {
  const { t } = useTranslation();

  return (
    <StatusPage
      icon="alert"
      title={t('somethingWentWrong')}
      actions={<Button size="lg" onClick={retry}>{t('retryAction')}</Button>}
    >
      <p>{t('errors.generic')}</p>
    </StatusPage>
  );
}
