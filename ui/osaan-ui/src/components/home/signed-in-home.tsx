'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/components/layout/app-shell';
import { Container } from '@/components/layout/container';
import { Icon } from '@/components/layout/icon';
import { buttonClasses } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useAppSession } from '@/hooks/use-app-session';
import { useCompetences, useRecentRatings } from '@/hooks/use-competences';
import { useManagerAccess } from '@/hooks/use-nav-links';
import { useProjects } from '@/hooks/use-projects';
import { useSubscriptions } from '@/hooks/use-subscriptions';
import { apiErrorMessage } from '@/lib/api-error-message';
import { isCompetence, isRecentRating, isSubscription } from '@/types/api';
import { Tree } from './art';
import { Invitation } from './invitation';
import { Projects } from './projects';
import { RecentRatings } from './recent-ratings';
import { StrongestSkills } from './strongest-skills';
import { Subscriptions } from './subscriptions';

/** A cover page: the greeting, what the user lacks, and what there is to see */
function SignedInHome() {
  const { t } = useTranslation();
  const { userName } = useAppSession();
  const { isManager, isPending: managerPending } = useManagerAccess();
  const profile = useCompetences();
  const recent = useRecentRatings();
  const projects = useProjects(isManager);
  const subscriptions = useSubscriptions(isManager);

  // Everything below the greeting appears at once, so that nothing there moves as answers arrive.
  // It stays once shown: a retry must not take the page away.
  const settled =
    !managerPending && !profile.isPending && !recent.isPending && (!isManager || (!projects.isPending && !subscriptions.isPending));
  const [shown, setShown] = useState(false);
  if (settled && !shown) setShown(true);

  const message = (error: unknown) => (error ? apiErrorMessage(error, t) : undefined);
  const competences = (profile.data?.competences ?? []).filter(isCompetence);
  // Invitations only when it is known that there is nothing
  const noCompetences = profile.isSuccess && (profile.data.competences ?? []).length === 0;
  const noProjects = isManager && projects.isSuccess && projects.data.length === 0;

  return (
    <AppShell bleed>
      <Container className="grid min-h-[calc(100svh-8rem)] items-end gap-6 pt-10 md:min-h-[calc(100svh-4rem)] md:grid-cols-[1.1fr_1fr]">
        <div className="min-w-0 self-center md:pb-24">
          <h1 className="wrap-anywhere font-display text-5xl font-semibold leading-[1.05] md:text-8xl">
            {t('greeting', { name: userName?.split(' ')[0] ?? '' })}
          </h1>
          <Link href="/competences" className={buttonClasses('primary', 'lg', 'mt-8 h-auto min-h-12 max-w-full gap-2.5 py-2 text-center')}>
            {t('manageSkills')}
            <Icon name="arrow" className="h-4 w-4" />
          </Link>
        </div>
        <Tree className="h-[42svh] w-full self-end md:h-[76svh]" />
      </Container>

      {/* There before its text, so that the text is announced; the spinner is only its picture */}
      <p role="status" className="sr-only">
        {shown ? '' : t('loading')}
      </p>
      {!shown && (
        <div aria-hidden="true" className="min-h-svh py-10 text-center">
          <Spinner />
        </div>
      )}
      {shown && (
        <>
          {noCompetences && (
            <Invitation
              title={t('createProfile')}
              text={t('noSkillsInvite')}
              action={{ href: '/competences', label: t('createProfile') }}
            />
          )}
          {noProjects && (
            <Invitation
              title={t('firstProjectTitle')}
              text={t('firstProjectText')}
              action={{ href: '/projects', label: t('projects.create') }}
              secondary={noCompetences}
            />
          )}
          {(profile.isError || competences.length > 0) && (
            <StrongestSkills competences={competences} error={message(profile.error)} onRetry={() => void profile.refetch()} />
          )}
          <RecentRatings
            ratings={(recent.data ?? []).filter(isRecentRating)}
            error={message(recent.error)}
            onRetry={() => void recent.refetch()}
            isManager={isManager}
          />
          {isManager && (projects.isError || (projects.data?.length ?? 0) > 0) && (
            <Projects projects={projects.data ?? []} error={message(projects.error)} onRetry={() => void projects.refetch()} />
          )}
          {isManager && (
            <Subscriptions
              subscriptions={(subscriptions.data ?? []).filter(isSubscription)}
              error={message(subscriptions.error)}
              onRetry={() => void subscriptions.refetch()}
            />
          )}
        </>
      )}
    </AppShell>
  );
}

export { SignedInHome };
