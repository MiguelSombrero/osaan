'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useSearchEmployees } from '@/api/generated/competences/competences';
import { Icon } from '@/components/layout/icon';
import { RatingSegment } from '@/components/ui/rating-bar';
import { useSubscriptions } from '@/hooks/use-subscriptions';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import { isSubscription, type Subscription } from '@/types/api';
import { HomeCard, LoadFailed } from './home-card';

const LEVELS = [1, 2, 3, 4, 5];

/** How many people match a watch now: the manager's own search, counted */
function MatchCount({ watch }: { watch: Subscription }) {
  const { t } = useTranslation();
  const { data, isError } = useSearchEmployees({ skillName: watch.skillName, minRating: watch.rating });

  // A count that could not be read is not a count of nobody
  if (isError) return <span className="ml-auto text-xs text-muted">{t('matchesUnknown')}</span>;
  if (!data) return <span className="ml-auto" />;
  return (
    <span
      className={cn(
        'ml-auto whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
        data.length > 0 ? 'bg-brand-soft text-brand' : 'bg-background text-muted'
      )}
    >
      {t(data.length === 1 ? 'matchCountSingle' : 'matchCount', { count: data.length })}
    </span>
  );
}

/** The manager's watches, each a link to where they are handled */
function Watches() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useSubscriptions();
  const watches = (data ?? []).filter(isSubscription);

  return (
    <HomeCard title={t('yourWatches')} link={{ href: '/subscriptions', label: t('openSubscriptions') }}>
      <p role="status" className="text-sm text-muted">
        {isPending ? t('loading') : !error && watches.length === 0 ? t('noWatches') : ''}
      </p>
      {error && <LoadFailed message={apiErrorMessage(error, t)} onRetry={() => void refetch()} />}
      <ul className="divide-y divide-line">
        {watches.map((watch) => (
          <li key={watch.id} className="py-1">
            <Link href="/subscriptions" className="-mx-2.5 flex min-h-11 flex-wrap items-center gap-2.5 rounded-md px-2.5 py-2 hover:bg-tint">
              <span className="min-w-0 break-words font-medium">{watch.skillName}</span>
              <span aria-hidden="true" className="inline-flex shrink-0 gap-0.5">
                {LEVELS.map((level) => (
                  <RatingSegment key={level} level={level} rating={watch.rating} />
                ))}
              </span>
              <span className="sr-only">{t('atLeastLevel', { level: watch.rating })},</span>
              <MatchCount watch={watch} />
              <Icon name="next" className="h-4 w-4 text-brand" />
            </Link>
          </li>
        ))}
      </ul>
    </HomeCard>
  );
}

export { Watches };
