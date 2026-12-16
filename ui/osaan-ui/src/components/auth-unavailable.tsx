'use client';

import { useTranslation } from 'react-i18next';
import { StatusPage } from '@/components/status-page';
import { Button } from '@/components/ui/button';

/** A page whose session cannot be checked right now: nobody is signed out, so try again */
export function AuthUnavailable() {
  const { t } = useTranslation();

  return (
    <StatusPage
      icon="plug"
      title={t('statusPages.unavailable.title')}
      actions={
        <Button size="lg" className="md:min-w-44" onClick={() => window.location.reload()}>
          {t('retryAction')}
        </Button>
      }
    >
      <p>{t('statusPages.unavailable.message')}</p>
    </StatusPage>
  );
}
