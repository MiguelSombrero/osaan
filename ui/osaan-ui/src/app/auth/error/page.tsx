'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { StatusPage } from '@/components/status-page';
import { buttonClasses } from '@/components/ui/button';

// The codes Better Auth and Keycloak send back; the others get the default message
const MESSAGE_BY_CODE: Record<string, string> = {
  access_denied: 'accessDenied',
  state_mismatch: 'expired',
  please_restart_the_process: 'expired',
  oauth_provider_not_found: 'configuration',
};

function AuthErrorMessage() {
  const { t } = useTranslation();
  const error = useSearchParams().get('error');
  const message = (error && MESSAGE_BY_CODE[error]) || 'default';

  return <p>{t(`statusPages.signInFailed.${message}`)}</p>;
}

export default function AuthErrorPage() {
  const { t } = useTranslation();

  return (
    <StatusPage
      icon="alert"
      title={t('statusPages.signInFailed.title')}
      actions={
        <>
          <Link href="/auth/signin" className={buttonClasses('primary', 'lg', 'md:min-w-44')}>
            {t('signInAgain')}
          </Link>
          <Link href="/" className={buttonClasses('secondary', 'lg', 'md:min-w-44')}>
            {t('toHome')}
          </Link>
        </>
      }
    >
      {/* The code is in the address, which a prerendered page does not know: only the message waits for it */}
      <Suspense>
        <AuthErrorMessage />
      </Suspense>
    </StatusPage>
  );
}
