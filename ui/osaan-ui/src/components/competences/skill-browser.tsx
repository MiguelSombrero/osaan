'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/fetcher';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import { useSkillByName, useSkills } from '@/hooks/use-skills';
import { SearchInput, Spinner, EmptyState, ErrorState, Pagination, Button } from '@/components/ui';
import { AddSkillOffer, type AddedSkill } from './add-skill-offer';
import { SkillCard } from './skill-card';
import type { SelectedSkill } from '@/hooks/use-competence-selection';
import type { Rating } from '@/types/rating';
import type { Skill } from '@/types/api';

interface SkillBrowserProps {
  selectedSkills: Map<string, SelectedSkill>;
  /** The user's own levels by skill name: the profile carries no skill id */
  owned?: Map<string, number>;
  onToggle: (skill: Skill) => void;
  onRate: (skillId: string, rating: Rating) => void;
  /** Chooses a skill just added, or found to exist already */
  onSelect: (skill: Skill) => void;
  /** Skills that have left the catalogue since the search */
  removed?: string[];
}

function SkillBrowser({ selectedSkills, owned, onToggle, onRate, onSelect, removed = [] }: SkillBrowserProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  const [added, setAdded] = useState<AddedSkill | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  // A new search starts on the first page. Adjusting state while rendering,
  // rather than in an effect, avoids one request for the old page.
  const [previousQuery, setPreviousQuery] = useState(searchQuery);
  if (previousQuery !== searchQuery) {
    setPreviousQuery(searchQuery);
    setPage(0);
    setAdded(null);
  }

  // As the catalogue stores it
  const name = searchQuery.trim().toLowerCase();

  const { data, isLoading, isPlaceholderData, error, refetch } = useSkills({
    query: searchQuery.trim() || undefined,
    page,
    size: 12,
  }, page > 0);
  const skills = data?.skills ?? [];
  const found = data?.totalElements ?? skills.length;

  // The one just added comes first, whatever page it sorts on, until the search changes
  const pinned = added?.skill.name === name && !removed.includes(added.skill.id) ? added : null;
  const shown = pinned ? [pinned.skill, ...skills.filter((skill) => skill.id !== pinned.skill.id)] : skills;

  // Offered only once it is known that no skill has the name: a slow answer never offers wrongly
  const searched = !!data && !isPlaceholderData && !error && name !== '' && !pinned;
  const unmatched = searched && !skills.some((skill) => skill.name === name);
  const allShown = (data?.totalElements ?? 0) <= (data?.skills?.length ?? 0);
  const lookup = useSkillByName(name, unmatched && !allShown);
  const lookupStatus = lookup.error instanceof ApiError ? lookup.error.status : undefined;
  const free = unmatched && (allShown || (lookupStatus === 404 && !lookup.isFetching));
  const lookupFailed = unmatched && !allShown && !!lookup.error && lookupStatus !== 404;

  useEffect(() => {
    // The added skill is first: on to its rating. Scrolled after, as the rating is still opening
    const card = gridRef.current?.firstElementChild;
    if (!pinned || !card) return;
    card.querySelector<HTMLElement>('button[aria-pressed]')?.focus({ preventScroll: true });
    card.scrollIntoView?.({ block: 'nearest' });
    // Only when a skill is added: not when the list around it changes
  }, [added]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div>
      <div className="mb-6">
        <SearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          label={t('searchSkills')}
          placeholder={t('searchSkills')}
          className="max-w-md"
        />
      </div>

      <p role="status" className="sr-only">
        {data && !isLoading && t(found === 1 ? 'skillCountSingle' : 'skillCount', { count: found })}
      </p>

      {/* Always there, so that a screen reader announces what appears in it */}
      <div role="status">
        {/* Gone once it is saved or deselected: it asks for a rating and a save */}
        {pinned && selectedSkills.has(pinned.skill.id) && (
          <p className="mb-3 text-sm text-foreground font-sans wrap-anywhere">
            {t(
              pinned.outcome === 'existing'
                ? 'skillAlreadyExists'
                : pinned.skill.approved === false
                  ? 'skillAddedWaiting'
                  : 'skillAdded',
              { name: pinned.skill.name }
            )}
          </p>
        )}
      </div>

      <div
        className={cn(
          shown.length === 0 || isLoading || error
            ? 'bg-surface border border-line rounded-card shadow-card overflow-hidden'
            : undefined
        )}
      >
        {isLoading && (
          <div className="flex flex-col items-center justify-center py-16 gap-3">
            <Spinner size="lg" />
            <p className="text-sm text-muted font-sans">{t('loading')}</p>
          </div>
        )}

        {error && !isLoading && (
          <ErrorState
            title={t('loadingError')}
            message={apiErrorMessage(error, t)}
            onRetry={() => refetch()}
          />
        )}

        {data && !isLoading && (
          <>
            {shown.length === 0 ? (
              <EmptyState
                title={t('noSkills')}
                description={searchQuery ? t('adjustSearch') : undefined}
                icon={
                  <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                }
              />
            ) : (
              <>
                <div ref={gridRef} className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {shown.map((skill) => (
                    <SkillCard
                      key={skill.id}
                      skill={skill}
                      selected={selectedSkills.has(skill.id)}
                      rating={selectedSkills.get(skill.id)?.rating ?? null}
                      ownedRating={owned?.get(skill.name)}
                      onToggle={onToggle}
                      onRate={onRate}
                    />
                  ))}
                </div>
                {(data.totalPages ?? 0) > 1 && (
                  <Pagination
                    page={data.page ?? 0}
                    totalPages={data.totalPages ?? 0}
                    totalElements={data.totalElements ?? 0}
                    onPrev={() => setPage((data.page ?? 0) - 1)}
                    onNext={() => setPage((data.page ?? 0) + 1)}
                    isFirst={isPlaceholderData || (data.first ?? true)}
                    isLast={isPlaceholderData || (data.last ?? true)}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>

      {free && (
        <AddSkillOffer
          key={name}
          name={name}
          onAdded={(skill, outcome) => {
            onSelect(skill);
            setAdded({ skill, outcome });
          }}
        />
      )}

      {lookupFailed && (
        <div role="alert" className="mt-3 flex flex-wrap items-center gap-3">
          <p className="text-sm text-error font-sans wrap-anywhere">{t('skillLookupFailed', { name })}</p>
          <Button variant="secondary" size="md" onClick={() => lookup.refetch()}>
            {t('retryAction')}
          </Button>
        </div>
      )}
    </div>
  );
}

export { SkillBrowser };
