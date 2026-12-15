'use client';

import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { EmptyState, Spinner, ErrorState } from '@/components/ui';
import { ConditionsBox, ResultList, TeamTray } from '@/components/manager';
import { useEmployeeSearch } from '@/hooks/use-employee-search';
import { toEmployeeSearchResults, type EmployeeSearchResult } from '@/types/api';

export const dynamic = 'force-dynamic';

const icon = (paths: React.ReactNode) => (
  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths}
  </svg>
);

export default function ManagerPage() {
  const { t } = useTranslation();
  const { data: found, isLoading, error, search, hasSearched, params, refetch } = useEmployeeSearch();
  const data = found && toEmployeeSearchResults(found);
  const [team, setTeam] = useState<EmployeeSearchResult[]>([]);
  // On a phone the conditions fold into one line once there are results to look at
  const [conditionsOpen, setConditionsOpen] = useState(true);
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
  const summary = params
    ? `${params.skillName} · ${params.minRating < 5 ? t('ratingOrHigher', { level: levelName(params.minRating) }) : levelName(params.minRating)}`
    : t('noConditions');

  const showList = data && data.length > 0 && !isLoading && !error;
  const count = data && !isLoading && !error ? data.length : null;

  return (
    <AppShell header={<PageHeader title={t('findBySkill')} subtitle={t('findTalentSubtitle')} />}>
      <div className="flex flex-col gap-6 pb-24 md:grid md:grid-cols-[21rem_minmax(0,1fr)] md:items-start">
        <section aria-labelledby={headingId} className="rounded-card bg-surface shadow-card md:sticky md:top-4">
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
              isLoading={isLoading}
              onSearch={(next) => {
                search(next);
                setConditionsOpen(false);
              }}
            />
          </div>
        </section>

        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="font-display text-xl font-semibold">{t('talent')}</h2>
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
                    params
                      ? t('noSearchResultsDescription', { skillName: params.skillName, minRating: params.minRating })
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
