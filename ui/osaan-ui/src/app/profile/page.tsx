'use client';

import Link from 'next/link';
import { Trans, useTranslation } from 'react-i18next';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { ProfileHeader } from '@/components/profile/profile-header';
import { RolesCard } from '@/components/profile/roles-card';
import { SkillsCard } from '@/components/profile/skills-card';
import { buttonClasses } from '@/components/ui/button';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { useAppSession } from '@/hooks/use-app-session';
import { useCompetences, useOwnRatingHistory } from '@/hooks/use-competences';
import { useOwnEmployee } from '@/hooks/use-own-employee';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isCompetence, toRatingHistories } from '@/types/api';

export const dynamic = 'force-dynamic';

export default function ProfilePage() {
  const { t } = useTranslation();
  const session = useAppSession();
  const own = useOwnEmployee();
  const competences = useCompetences();
  const history = useOwnRatingHistory();

  const record = own.data?.employee;
  // The record is what managers see in Find talent, and the service refreshes it from Keycloak
  // when it is read here. Only a user with no record yet has the session's name and email.
  const name = record ? `${record.firstName} ${record.lastName}` : (session.userName ?? '');
  const email = record ? record.email : (session.userEmail ?? '');

  if (!own.data) {
    return (
      <AppShell header={<PageHeader title={t('profile')} />}>
        {own.isError ? (
          <ErrorState message={apiErrorMessage(own.error, t)} onRetry={() => void own.refetch()} />
        ) : (
          <div className="flex justify-center py-16"><Spinner size="lg" /></div>
        )}
      </AppShell>
    );
  }

  return (
    <AppShell header={<ProfileHeader name={name} email={email} />}>
      <div className="grid gap-4 md:grid-cols-[20rem_1fr] md:items-start md:gap-6">
        <SkillsCard
          history={{
            entries: history.data && toRatingHistories(history.data),
            failed: history.isError,
            onRetry: () => void history.refetch(),
            note: t('history.noteOwn'),
          }}
          competences={(competences.data?.competences ?? []).filter(isCompetence)}
          isLoading={competences.isLoading}
          failed={competences.isError}
          className="md:col-start-2 md:row-start-1"
          empty={
            <div className="grid gap-2">
              <p className="font-medium">{t('profileEmpty')}</p>
              <p>{t('profileEmptyHint')}</p>
              <p className="mt-2">
                <Link href="/competences" className={buttonClasses('primary', 'lg')}>{t('chooseSkills')}</Link>
              </p>
            </div>
          }
          note={
            <p className="text-sm text-muted">
              <Trans
                i18nKey="profileSkillsNote"
                components={{ page: <Link href="/competences" className="font-medium text-action underline underline-offset-4" /> }}
              />
            </p>
          }
        />
        <RolesCard roles={own.data.roles} />
      </div>
    </AppShell>
  );
}
