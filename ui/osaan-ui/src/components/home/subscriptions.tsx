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

/** How many people match a subscription now: the manager's own search, counted */
function MatchCount({ subscription }: { subscription: Subscription }) {
  const { t } = useTranslation();
  const { data, isError } = useSearchEmployees({
    condition: subscription.conditions.map((c) => `${c.skillId}:${c.minRating}`),
  });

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

/** The manager's subscriptions, each a link to the search it holds in Find talent */
function Subscriptions() {
  const { t } = useTranslation();
  const { data, error, isPending, refetch } = useSubscriptions();
  const subscriptions = (data ?? []).filter(isSubscription);

  return (
    <HomeCard title={t('yourSubscriptions')} link={{ href: '/manager', label: t('manageSubscriptions') }}>
      <p role="status" className="text-sm text-muted">
        {isPending ? t('loading') : !error && subscriptions.length === 0 ? t('noSubscriptionsYet') : ''}
      </p>
      {error && <LoadFailed message={apiErrorMessage(error, t)} onRetry={() => void refetch()} />}
      <ul className="divide-y divide-line">
        {subscriptions.map((subscription) => (
          <li key={subscription.id} className="py-1">
            <Link href={`/manager?subscription=${subscription.id}`} className="-mx-2.5 flex min-h-11 flex-wrap items-center gap-2.5 rounded-md px-2.5 py-2 hover:bg-tint">
              <span className="flex min-w-0 flex-col gap-1">
                {subscription.conditions.map((condition) => (
                  <span key={condition.skillId} className="flex flex-wrap items-center gap-2.5">
                    <span className="min-w-0 break-words font-medium">{condition.skillName}</span>
                    <span aria-hidden="true" className="inline-flex shrink-0 gap-0.5">
                      {LEVELS.map((level) => (
                        <RatingSegment key={level} level={level} rating={condition.minRating} />
                      ))}
                    </span>
                    <span className="sr-only">{t('atLeastLevel', { level: condition.minRating })},</span>
                  </span>
                ))}
              </span>
              <MatchCount subscription={subscription} />
              <Icon name="next" className="h-4 w-4 text-brand" />
            </Link>
          </li>
        ))}
      </ul>
    </HomeCard>
  );
}

export { Subscriptions };
