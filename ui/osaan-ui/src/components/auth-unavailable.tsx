'use client';

import { useTranslation } from 'react-i18next';
import { ErrorState } from '@/components/ui/error-state';

/** A page whose session cannot be checked right now: nobody is signed out, so try again */
export function AuthUnavailable() {
  const { t } = useTranslation();

  return (
    <main className="min-h-screen bg-[var(--background)] flex items-center justify-center">
      <ErrorState message={t('errors.status503')} onRetry={() => window.location.reload()} />
    </main>
  );
}
