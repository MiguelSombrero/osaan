'use client';

import { useTranslation } from 'react-i18next';
import { useGetOwnEmployee } from '@/api/generated/employees/employees';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { ProfileHeader } from '@/components/profile/profile-header';
import { RolesCard } from '@/components/profile/roles-card';
import { SkillsCard } from '@/components/profile/skills-card';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { useAppSession } from '@/hooks/use-app-session';
import { useCompetences } from '@/hooks/use-competences';
import { apiErrorMessage } from '@/lib/api-error-message';

export const dynamic = 'force-dynamic';

export default function ProfilePage() {
  const { t } = useTranslation();
  const session = useAppSession();
  const own = useGetOwnEmployee();
  const competences = useCompetences();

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
        <SkillsCard profile={competences.data} isLoading={competences.isLoading} failed={competences.isError} />
        <RolesCard roles={own.data.roles} />
      </div>
    </AppShell>
  );
}
