'use client';

import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/layout/icon';
import { APP_ROLES, type AppRole } from '@/lib/auth/roles';

/** The roles only the user themselves sees, in words, and why they cannot be edited here */
export function RolesCard({ roles }: { roles: readonly AppRole[] }) {
  const { t } = useTranslation();
  const headingId = useId();
  // The same order for everyone, whatever order the token lists them in
  const held = APP_ROLES.filter((role) => roles.includes(role));

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card bg-tint p-5 md:col-start-1 md:row-start-1 md:p-6">
      <span className="flex items-center gap-1.5 text-sm font-semibold text-brand">
        <Icon name="lock" className="h-4 w-4" />
        {t('profilePrivate')}
      </span>
      <h2 id={headingId} className="text-2xl">{t('yourRoles')}</h2>
      <dl className="flex flex-col gap-3">
        {held.map((role) => (
          <div key={role}>
            <dt className="font-medium">{t(`role${role}`)}</dt>
            <dd className="text-muted">{t(`role${role}Description`)}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">{t('profileManagedByKeycloak')}</p>
    </section>
  );
}
