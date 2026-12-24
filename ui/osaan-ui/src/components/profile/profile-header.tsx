'use client';

import { useTranslation } from 'react-i18next';
import { Container } from '@/components/layout/container';
import { initials } from '@/components/layout/account';

/** The profile's title band: who the page is about, as the page's `h1` */
export function ProfileHeader({ name, email }: { name: string; email: string }) {
  const { t } = useTranslation();

  return (
    <div className="on-frame bg-frame text-frame-text">
      <Container className="flex items-center gap-4 pt-5 pb-7">
        <span
          className="grid h-18 w-18 shrink-0 place-items-center rounded-full bg-accent font-display text-2xl font-semibold text-accent-text"
          aria-hidden="true"
        >
          {initials(name)}
        </span>
        <div className="min-w-0">
          <p className="text-sm uppercase tracking-wider text-accent" suppressHydrationWarning>{t('profile')}</p>
          <h1 className="wrap-anywhere font-display text-3xl font-semibold text-frame-text md:text-4xl">{name}</h1>
          <p className="mt-1 wrap-anywhere text-sm">{email}</p>
        </div>
      </Container>
    </div>
  );
}
