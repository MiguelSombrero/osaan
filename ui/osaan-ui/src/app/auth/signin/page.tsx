'use client';

import { useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { StatusPage } from '@/components/status-page';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/client';
import { PROVIDER_ID } from '@/lib/auth/provider';

const callbackPath = (requested: string | null) =>
  // Only a path in this app: never a way to send the user somewhere else after sign-in
  requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/';

// Reached only from the proxy's redirect: starts Keycloak sign-in at once. The button is for a
// browser that does not leave, and for when the first attempt failed to start.
export default function SignInPage() {
  const { t } = useTranslation();
  const router = useRouter();

  const signIn = useCallback(() => {
    const requested = new URLSearchParams(window.location.search).get('callbackUrl');
    // On success the browser leaves for Keycloak. When sign-in cannot even start
    // (the auth service is not ready), say so instead of spinning for ever.
    void authClient.signIn
      .social({ provider: PROVIDER_ID, callbackURL: callbackPath(requested) })
      .then(({ error }) => {
        if (error) router.replace('/auth/error?error=server_error');
      });
  }, [router]);

  useEffect(signIn, [signIn]);

  return (
    <StatusPage
      icon="key"
      tone="info"
      title={t('statusPages.signingIn.title')}
      actions={
        <Button variant="secondary" size="lg" className="md:min-w-44" onClick={signIn}>
          {t('signInButton')}
        </Button>
      }
    >
      <p role="status" className="flex items-center justify-center gap-2">
        <span aria-hidden="true" className="inline-block h-5 w-5 shrink-0 rounded-full border-2 border-line border-t-action animate-spin" />
        {t('statusPages.signingIn.message')}
      </p>
      <p className="mt-3 text-sm">{t('statusPages.signingIn.stuck')}</p>
    </StatusPage>
  );
}
