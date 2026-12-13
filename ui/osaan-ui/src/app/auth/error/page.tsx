'use client';

import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

function AuthErrorContent() {
  const { t } = useTranslation();
  const searchParams = useSearchParams();
  const error = searchParams.get('error');

  // The codes Better Auth and Keycloak send back
  const errorMessageKey: Record<string, string> = {
    oauth_provider_not_found: 'authErrorConfiguration',
    access_denied: 'authErrorAccessDenied',
    state_mismatch: 'authErrorVerification',
    please_restart_the_process: 'authErrorVerification',
  };

  const messageKey = error ? (errorMessageKey[error] ?? 'authErrorDefault') : 'authErrorDefault';

  return (
    <div className="min-h-screen bg-background flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <span className="font-display text-3xl font-semibold text-brand">Osaan</span>
        </div>

        <div className="bg-surface border border-line rounded-card p-8 shadow-card">
          <div className="flex justify-center mb-5">
            <div className="flex items-center justify-center h-12 w-12 rounded-full bg-error-soft">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" className="text-error" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
          </div>

          <h1 className="font-display text-xl font-semibold mb-2 text-center" suppressHydrationWarning>
            {t('authError')}
          </h1>
          <p className="text-sm text-muted font-sans mb-7 text-center" suppressHydrationWarning>
            {t(messageKey)}
          </p>

          <div className="space-y-2.5">
            <Link href="/auth/signin" className="block">
              <Button variant="primary" size="lg" className="w-full" suppressHydrationWarning>
                {t('tryAgain')}
              </Button>
            </Link>
            <Link href="/" className="block">
              <Button variant="secondary" size="lg" className="w-full" suppressHydrationWarning>
                {t('backToHome')}
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthErrorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-background flex items-center justify-center">
          <span className="inline-block h-6 w-6 rounded-full border-2 border-line border-t-action animate-spin" />
        </div>
      }
    >
      <AuthErrorContent />
    </Suspense>
  );
}
