'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import { AppShell } from '@/components/layout/app-shell';
import { Icon } from '@/components/layout/icon';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState, Spinner, ErrorState } from '@/components/ui';
import { ConditionsBox, ResultList, SubscriptionsPanel, TeamTray, searchName } from '@/components/manager';
import type { Condition } from '@/components/manager/conditions-box';
import { useEmployeeSearch } from '@/hooks/use-employee-search';
import { useTransient } from '@/hooks/use-transient';
import { useCreateSubscription, useDeleteSubscription, useSubscriptions } from '@/hooks/use-subscriptions';
import {
  isSubscription,
  toEmployeeSearchResults,
  type EmployeeSearchResult,
  type Subscription,
} from '@/types/api';
import type { Rating } from '@/types/rating';

export const dynamic = 'force-dynamic';

const icon = (paths: React.ReactNode) => (
  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths}
  </svg>
);

export default function ManagerPage() {
  const { t } = useTranslation();
  const { data: found, isLoading, error, search, hasSearched, refetch } = useEmployeeSearch();
  const subscriptionsQuery = useSubscriptions();
  const createSubscription = useCreateSubscription();
  const deleteSubscription = useDeleteSubscription();
  const subscriptions = useMemo(
    () => (subscriptionsQuery.data ?? []).filter(isSubscription),
    [subscriptionsQuery.data]
  );
  // The conditions in the box, and the ones last searched, which the results are for
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [searched, setSearched] = useState<Condition[] | null>(null);
  const [notice, showNotice] = useTransient<{ text: string; failed: boolean }>();
  const data = found && toEmployeeSearchResults(found);
  const [team, setTeam] = useState<EmployeeSearchResult[]>([]);
  // On a phone the conditions fold into one line once there are results to look at
  const [conditionsOpen, setConditionsOpen] = useState(true);
  const [subscriptionsOpen, setSubscriptionsOpen] = useState(false);
  const conditionsId = useId();
  const headingId = useId();

  const toggleEmployee = (employee: EmployeeSearchResult) =>
    setTeam((prev) =>
      prev.some((member) => member.id === employee.id)
        ? prev.filter((member) => member.id !== employee.id)
        : [...prev, employee]
    );

  const removeEmployee = (employeeId: string) => setTeam((prev) => prev.filter((member) => member.id !== employeeId));

  const levelName = (rating: number) => t(`rating${rating}`, { defaultValue: String(rating) });
  const summary = searched
    ? searched
        .map((c) => `${c.skillName} · ${c.minRating < 5 ? t('ratingOrHigher', { level: levelName(c.minRating) }) : levelName(c.minRating)}`)
        .join(', ')
    : t('noConditions');

  const subscriptionOf = (condition: Condition | undefined) =>
    condition && subscriptions.find((s) => s.skillId === condition.skillId && s.rating === condition.minRating);
  // A subscription holds one condition, so several are never one
  const onlyCondition = (list: Condition[] | null) => (list?.length === 1 ? list[0] : undefined);
  const subscribed = !!subscriptionOf(onlyCondition(conditions));
  const active = subscriptionOf(onlyCondition(searched));

  const runSearch = (list: Condition[]) => {
    setSearched(list);
    search({ condition: list.map((c) => `${c.skillId}:${c.minRating}`) });
    setConditionsOpen(false);
    setSubscriptionsOpen(false);
  };

  const load = (subscription: Subscription) => {
    const condition = { skillId: subscription.skillId, skillName: subscription.skillName, minRating: subscription.rating as Rating };
    setConditions([condition]);
    runSearch([condition]);
  };

  // ?subscription= opens Find talent with that subscription loaded; an id that is not the manager's is ignored
  const linked = useSearchParams().get('subscription');
  const loadedLink = useRef<string | null>(null);
  const linkedSubscription = subscriptions.find((s) => s.id === linked);
  useEffect(() => {
    if (linkedSubscription && loadedLink.current !== linkedSubscription.id) {
      loadedLink.current = linkedSubscription.id;
      load(linkedSubscription);
    }
  });

  const subscribe = async (condition: Condition) => {
    const name = searchName(condition.skillName, condition.minRating);
    try {
      await createSubscription.mutateAsync({ skillId: condition.skillId, rating: condition.minRating });
      showNotice({ text: t('subscriptionAdded', { name }), failed: false }, 6000);
    } catch {
      showNotice({ text: t('subscriptionAddFailed'), failed: true }, 6000);
    }
  };

  const unsubscribe = async (subscription: Subscription) => {
    const name = searchName(subscription.skillName, subscription.rating);
    try {
      await deleteSubscription.mutateAsync(subscription.id);
      showNotice({ text: t('subscriptionRemoved', { name }), failed: false }, 3000);
      return true;
    } catch {
      showNotice({ text: t('subscriptionRemoveFailed'), failed: true }, 6000);
      return false;
    }
  };

  const showList = data && data.length > 0 && !isLoading && !error;
  const count = data && !isLoading && !error ? data.length : null;

  return (
    <AppShell header={<PageHeader title={t('findBySkill')} subtitle={t('findTalentSubtitle')} />}>
      {/* Always there, so that a screen reader announces what appears in it. Fixed, so that it
          is seen however far the page is scrolled */}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
        {notice && (
          <div
            className={cn(
              'flex items-center gap-2 rounded-card border px-4 py-3 text-sm font-medium font-sans shadow-lifted',
              notice.failed ? 'border-error bg-error-soft text-error' : 'border-success bg-success-soft text-success'
            )}
          >
            <Icon name={notice.failed ? 'close' : 'check'} className="h-4 w-4" />
            {notice.text}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-6 md:grid md:grid-cols-[21rem_minmax(0,1fr)] md:items-start">
        <div className="flex flex-col gap-4 md:sticky md:top-4 md:-m-1 md:max-h-[calc(100vh-2rem)] md:overflow-y-auto md:p-1">
          <section aria-labelledby={headingId} className="rounded-card bg-surface shadow-card">
            <button
              type="button"
              aria-expanded={conditionsOpen}
              aria-controls={conditionsId}
              onClick={() => setConditionsOpen((open) => !open)}
              className="flex w-full items-center justify-between gap-3 rounded-card px-5 py-3.5 text-left md:hidden"
            >
              <span className="min-w-0">
                <span className="block font-display text-lg font-semibold text-brand">{t('conditions')}</span>
                <span className="block truncate text-sm text-muted font-sans">{summary}</span>
              </span>
              <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand font-sans">
                {t('editSearch')}
              </span>
            </button>
            <div id={conditionsId} className={cn('p-5', !conditionsOpen && 'max-md:hidden')}>
              <h2 id={headingId} className="mb-3 font-display text-lg font-semibold max-md:sr-only">
                {t('conditions')}
              </h2>
              <ConditionsBox
                conditions={conditions}
                onChange={setConditions}
                onSearch={runSearch}
                onSubscribe={(condition) => void subscribe(condition)}
                subscribed={subscribed}
                isLoading={isLoading}
                isSubscribing={createSubscription.isPending}
              />
            </div>
          </section>

          <SubscriptionsPanel
            subscriptions={subscriptions}
            isPending={subscriptionsQuery.isPending}
            error={subscriptionsQuery.error}
            onRetry={() => void subscriptionsQuery.refetch()}
            activeId={active?.id}
            open={subscriptionsOpen}
            onOpenChange={setSubscriptionsOpen}
            onPick={load}
            onRemove={unsubscribe}
          />
        </div>

        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="font-display text-xl font-semibold">{t('talent')}</h2>
            {active && (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand font-sans">
                <Icon name="check" className="h-3.5 w-3.5" />
                {t('subscribedSearch')}
              </span>
            )}
            <p role="status" className="text-sm text-muted font-sans">
              {count === null ? '' : t(count === 1 ? 'resultsCountSingle' : 'resultsCount', { count })}
            </p>
          </div>

          {showList ? (
            <ResultList results={data} team={team} onToggle={toggleEmployee} />
          ) : (
            <div className="min-h-64 overflow-hidden rounded-card bg-surface shadow-card">
              {!hasSearched && !isLoading && (
                <EmptyState
                  title={t('noSearchYet')}
                  icon={icon(
                    <>
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" y1="21" x2="16.65" y2="16.65" />
                    </>
                  )}
                />
              )}

              {isLoading && (
                <div className="flex flex-col items-center justify-center gap-3 py-16">
                  <Spinner size="lg" />
                  <p className="text-sm text-muted font-sans">{t('loading')}</p>
                </div>
              )}

              {error && !isLoading && (
                <ErrorState title={t('loadingError')} message={apiErrorMessage(error, t)} onRetry={() => refetch()} />
              )}

              {data && data.length === 0 && !isLoading && !error && (
                <EmptyState
                  title={t('noSearchResults')}
                  description={
                    searched
                      ? t('noSearchResultsDescription', {
                          conditions: searched.map((c) => searchName(c.skillName, c.minRating)).join(', '),
                        })
                      : undefined
                  }
                  icon={icon(
                    <>
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </>
                  )}
                />
              )}
            </div>
          )}
        </div>
      </div>

      <TeamTray team={team} onRemove={removeEmployee} />
    </AppShell>
  );
}
