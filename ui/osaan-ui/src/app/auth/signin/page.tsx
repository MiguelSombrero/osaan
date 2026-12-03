'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { Suspense } from 'react';
import { authClient } from '@/lib/auth/client';
import { PROVIDER_ID } from '@/lib/auth/provider';

// This page is only reached when the proxy redirects an unauthenticated
// user from a protected route. It auto-triggers Keycloak sign-in immediately
// with no visible UI, so there is no intermediary page.
function AutoSignIn() {
  const { t } = useTranslation();
  const router = useRouter();
  const searchParams = useSearchParams();
  const requested = searchParams.get('callbackUrl');
  // Only a path in this app: never a way to send the user somewhere else after sign-in
  const callbackUrl =
    requested && requested.startsWith('/') && !requested.startsWith('//') ? requested : '/competences';

  useEffect(() => {
    // On success the browser leaves for Keycloak. When sign-in cannot even start
    // (the auth service is not ready), say so instead of spinning for ever.
    void authClient.signIn
      .social({ provider: PROVIDER_ID, callbackURL: callbackUrl })
      .then(({ error }) => {
        if (error) router.replace('/auth/error?error=server_error');
      });
  }, [callbackUrl, router]);

  return (
    <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <span className="inline-block h-6 w-6 rounded-full border-2 border-stone-300 border-t-saffron-600 animate-spin" />
        <p className="text-sm text-stone-500 font-sans" suppressHydrationWarning>{t('redirecting')}</p>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--background)] flex items-center justify-center">
          <span className="inline-block h-6 w-6 rounded-full border-2 border-stone-300 border-t-saffron-600 animate-spin" />
        </div>
      }
    >
      <AutoSignIn />
    </Suspense>
  );
}
