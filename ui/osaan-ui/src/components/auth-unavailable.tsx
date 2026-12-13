'use client';

import { useTranslation } from 'react-i18next';
import { AppShell } from '@/components/layout/app-shell';
import { ErrorState } from '@/components/ui/error-state';

/** A page whose session cannot be checked right now: nobody is signed out, so try again */
export function AuthUnavailable() {
  const { t } = useTranslation();

  return (
    <AppShell account={false}>
      <ErrorState message={t('errors.status503')} onRetry={() => window.location.reload()} />
    </AppShell>
  );
}
