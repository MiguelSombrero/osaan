'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { AppShell } from '@/components/layout/app-shell';
import { Icon } from '@/components/layout/icon';
import { PageHeader } from '@/components/layout/page-header';
import { buttonClasses } from '@/components/ui/button';
import { useAppSession } from '@/hooks/use-app-session';
import { useIsWide } from '@/hooks/use-is-wide';
import { useIsManager } from '@/hooks/use-nav-links';
import { RecentRatings } from './recent-ratings';
import { Subscriptions } from './subscriptions';

/** A cover page: what is new, and the way to the pages where things are done */
function SignedInHome() {
  const { t } = useTranslation();
  const { userName } = useAppSession();
  const isManager = useIsManager();
  const isWide = useIsWide();

  const header = (
    <PageHeader
      title={t('greeting', { name: userName?.split(' ')[0] ?? '' })}
      action={
        <Link href="/competences" className={buttonClasses('accent', 'lg', 'gap-2.5 text-sm')}>
          {t('manageSkills')}
          <Icon name="arrow" className="h-4 w-4" />
        </Link>
      }
    />
  );

  const updates = <RecentRatings key="updates" isManager={isManager} />;
  const subscriptions = isManager ? <Subscriptions key="subscriptions" /> : null;

  return (
    <AppShell header={header}>
      <div className={isManager ? 'grid items-start gap-5 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]' : 'grid gap-5'}>
        {/* A phone shows the subscriptions first, and reads them first */}
        {isWide ? [updates, subscriptions] : [subscriptions, updates]}
      </div>
    </AppShell>
  );
}

export { SignedInHome };
