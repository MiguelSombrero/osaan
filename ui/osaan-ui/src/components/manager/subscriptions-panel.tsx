'use client';

import { useEffect, useId, useRef } from 'react';
import { useQueries } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { getSearchEmployeesQueryOptions } from '@/api/generated/competences/competences';
import { Icon } from '@/components/layout/icon';
import { Button } from '@/components/ui/button';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import type { Subscription } from '@/types/api';

/** "Java 4+, Docker 3+": the search a subscription is, as one short name */
function searchName(conditions: { skillName: string; minRating: number }[]) {
  return conditions.map((c) => `${c.skillName} ${c.minRating}${c.minRating < 5 ? '+' : ''}`).join(', ');
}

interface SubscriptionsPanelProps {
  subscriptions: Subscription[];
  isPending: boolean;
  error: Error | null;
  onRetry: () => void;
  /** The subscription whose search the results are */
  activeId?: string;
  /** The panel is folded away on a phone until it is opened; a pick folds it again */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (subscription: Subscription) => void;
  /** Resolves to whether it was removed */
  onRemove: (subscription: Subscription) => Promise<boolean>;
}

/** How many people match each subscription now: one search each, the cache shared with the results */
function useMatchCounts(subscriptions: Subscription[]) {
  return useQueries({
    queries: subscriptions.map((s) =>
      getSearchEmployeesQueryOptions({ condition: s.conditions.map((c) => `${c.skillId}:${c.minRating}`) })
    ),
    combine: (results) => results.map((r) => ({ count: r.data?.length, failed: r.isError })),
  });
}

function SubscriptionsPanel({
  subscriptions,
  isPending,
  error,
  onRetry,
  activeId,
  open,
  onOpenChange,
  onPick,
  onRemove,
}: SubscriptionsPanelProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const bodyId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const afterRemoval = useRef<{ removed: string; next?: string } | null>(null);
  const counts = useMatchCounts(subscriptions);

  // Those with matches first, the rest as the service lists them
  const rows = subscriptions
    .map((subscription, index) => ({ subscription, ...counts[index] }))
    .sort((a, b) => Number((b.count ?? 0) > 0) - Number((a.count ?? 0) > 0));

  // The remove button that had the focus is gone with its row: the focus goes on to a neighbour
  useEffect(() => {
    const pending = afterRemoval.current;
    if (!pending || subscriptions.some((s) => s.id === pending.removed)) return;
    afterRemoval.current = null;
    const next = pending.next && document.querySelector<HTMLElement>(`[data-subscription="${pending.next}"]`);
    (next || heading.current)?.focus();
  }, [subscriptions]);

  const remove = async (id: string) => {
    const at = rows.findIndex((row) => row.subscription.id === id);
    const neighbour = rows[at + 1] ?? rows[at - 1];
    afterRemoval.current = { removed: id, next: neighbour?.subscription.id };
    // The list is read again before this resolves, so the effect above has moved the focus by then
    if (!(await onRemove(rows[at].subscription))) afterRemoval.current = null;
  };

  const levelName = (rating: number) => t(`rating${rating}`, { defaultValue: String(rating) });
  const count = subscriptions.length;
  const summary = isPending
    ? t('loading')
    : error
      ? t('subscriptionsLoadError')
      : t(count === 1 ? 'subscriptionCountSingle' : 'subscriptionCount', { count });

  return (
    <section aria-labelledby={headingId} className="rounded-card bg-surface shadow-card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={() => onOpenChange(!open)}
        className="flex w-full items-center justify-between gap-3 rounded-card px-5 py-3.5 text-left md:hidden"
      >
        <span className="min-w-0">
          <span className="block font-display text-lg font-semibold text-brand">{t('yourSubscriptions')}</span>
          <span className="block truncate text-sm text-muted font-sans">{summary}</span>
        </span>
        <span className="shrink-0 rounded-full bg-brand-soft px-3 py-1 text-sm font-medium text-brand font-sans">
          {t(open ? 'hide' : 'show')}
        </span>
      </button>
      <div id={bodyId} className={cn('p-5', !open && 'max-md:hidden')}>
        <h2
          ref={heading}
          id={headingId}
          tabIndex={-1}
          className="mb-3 font-display text-lg font-semibold outline-none max-md:sr-only"
        >
          {t('yourSubscriptions')}
        </h2>
        <p role="status" className="text-sm text-muted font-sans">
          {isPending ? t('subscriptionsLoading') : !error && count === 0 ? t('noSubscriptions') : ''}
        </p>
        {error && !isPending && (
          <div className="flex flex-wrap items-center gap-3 py-1">
            <div>
              <p role="alert" className="text-sm font-medium text-error font-sans">
                {t('subscriptionsLoadError')}
              </p>
              <p className="text-xs text-muted font-sans">{apiErrorMessage(error, t)}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              {t('retryAction')}
            </Button>
          </div>
        )}
        {count > 0 && (
          <ul aria-labelledby={headingId}>
            {rows.map(({ subscription, count: matches, failed }) => {
              const active = subscription.id === activeId;
              const name = searchName(subscription.conditions);
              return (
                <li
                  key={subscription.id}
                  className={cn(
                    'flex items-center gap-1 border-b border-l-4 border-b-line',
                    active ? 'border-l-brand bg-tint' : 'border-l-transparent'
                  )}
                >
                  <button
                    type="button"
                    data-subscription={subscription.id}
                    aria-current={active ? 'true' : undefined}
                    onClick={() => onPick(subscription)}
                    className="grid min-h-11 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 rounded-md px-2 py-1.5 text-left font-sans hover:bg-tint"
                  >
                    <span className="min-w-0 space-y-1">
                      {subscription.conditions.map((condition) => (
                        <span key={condition.skillId} className="block">
                          <span className="block truncate font-semibold text-foreground">{condition.skillName}</span>
                          <span className="block text-xs text-muted">
                            {condition.minRating < 5
                              ? t('ratingOrHigher', { level: levelName(condition.minRating) })
                              : levelName(condition.minRating)}
                          </span>
                        </span>
                      ))}
                    </span>
                    <span className="whitespace-nowrap text-xs text-muted">
                      {failed
                        ? t('matchesUnknown')
                        : matches === undefined
                          ? ''
                          : t(matches === 1 ? 'matchCountSingle' : 'matchCount', { count: matches })}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label={t('removeSubscription', { name })}
                    onClick={() => void remove(subscription.id)}
                    className="grid size-9 shrink-0 place-items-center rounded-full text-foreground hover:bg-tint"
                  >
                    <Icon name="close" className="h-3.5 w-3.5" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export { SubscriptionsPanel, searchName };
