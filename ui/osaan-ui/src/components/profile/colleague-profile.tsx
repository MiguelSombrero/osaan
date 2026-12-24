'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/fetcher';
import { getColleagueProfilePathEmployeeIdRegExp } from '@/api/generated/zod/competences';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { ProfileHeader } from '@/components/profile/profile-header';
import { SkillsCard } from '@/components/profile/skills-card';
import { ErrorState } from '@/components/ui/error-state';
import { Spinner } from '@/components/ui/spinner';
import { useAppSession } from '@/hooks/use-app-session';
import { useColleagueProfile, useColleagueRatingHistory } from '@/hooks/use-competences';
import { useManagerAccess } from '@/hooks/use-nav-links';
import { useOwnEmployee } from '@/hooks/use-own-employee';
import { apiErrorMessage } from '@/lib/api-error-message';
import { toColleagueProfile, toRatingHistories } from '@/types/api';

/** A profile as colleagues see it: no roles, and nothing that edits it */
export function ColleagueProfile({ employeeId }: { employeeId: string }) {
  const { t } = useTranslation();
  const isId = getColleagueProfilePathEmployeeIdRegExp.test(employeeId);
  const colleague = useColleagueProfile(employeeId, isId);
  const own = useOwnEmployee();
  const session = useAppSession();
  const access = useManagerAccess();
  const history = useColleagueRatingHistory(employeeId, isId && access.isManager);

  const unknown = !isId || (colleague.error instanceof ApiError && colleague.error.status === 404);
  const profile = unknown ? undefined : toColleagueProfile(colleague.data);
  // Data without a name or an email is no profile to show either
  const failed = !unknown && !profile && !colleague.isPending;
  // Whether the history shows is settled before the skills are drawn, so no row changes after
  const accessPending = session.isLoading || (session.isAuthenticated && access.isPending);
  const loading = !unknown && !failed && (!profile || accessPending);
  const isOwn = own.data?.employee?.id?.toLowerCase() === employeeId.toLowerCase();

  const name = profile ? `${profile.firstName} ${profile.lastName}` : '';
  const failure = colleague.error ? apiErrorMessage(colleague.error, t) : t('somethingWentWrong');

  return (
    <AppShell
      header={
        profile ? (
          <ProfileHeader name={name} email={profile.email} />
        ) : (
          <PageHeader title={t(unknown ? 'personNotFound' : 'profile')} />
        )
      }
    >
      {/* There before its text, so that a screen reader announces what happened */}
      <p role="status" className="sr-only">
        {loading ? t('loading') : unknown ? t('personNotFound') : failed ? failure : ''}
      </p>

      {loading && (
        <div className="flex justify-center py-16" aria-hidden="true">
          <Spinner size="lg" />
        </div>
      )}
      {unknown && (
        <p className="rounded-card bg-surface p-5 shadow-card md:p-6">{t('personNotFoundHint')}</p>
      )}
      {failed && <ErrorState message={failure} onRetry={() => void colleague.refetch()} />}
      {profile && !loading && (
        <div className="grid gap-4 md:gap-6">
          {isOwn && (
            <p className="rounded-card bg-tint p-5">
              {t('ownProfileAsSeen')}{' '}
              <Link href="/profile" className="font-medium text-action underline underline-offset-4">
                {t('openOwnProfile')}
              </Link>
            </p>
          )}
          <SkillsCard
            competences={profile.competences}
            empty={<p>{t('colleagueNoSkills')}</p>}
            history={
              access.isManager
                ? {
                    entries: history.data && toRatingHistories(history.data),
                    failed: history.isError,
                    onRetry: () => void history.refetch(),
                    note: t(isOwn ? 'history.noteOwn' : 'history.noteOther'),
                  }
                : undefined
            }
          />
        </div>
      )}
    </AppShell>
  );
}
