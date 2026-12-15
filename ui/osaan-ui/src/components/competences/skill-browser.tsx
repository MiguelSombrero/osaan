'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import { useGetSkills } from '@/api/generated/skills/skills';
import { isSkill } from '@/types/api';
import { SearchInput, Spinner, EmptyState, ErrorState, Pagination } from '@/components/ui';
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
}

function SkillBrowser({ selectedSkills, owned, onToggle, onRate }: SkillBrowserProps) {
  const { t } = useTranslation();
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);

  // A new search starts on the first page. Adjusting state while rendering,
  // rather than in an effect, avoids one request for the old page.
  const [previousQuery, setPreviousQuery] = useState(searchQuery);
  if (previousQuery !== searchQuery) {
    setPreviousQuery(searchQuery);
    setPage(0);
  }

  const { data, isLoading, error, refetch } = useGetSkills({
    query: searchQuery || undefined,
    page,
    size: 12,
  });
  const skills = (data?.skills ?? []).filter(isSkill);
  const found = data?.totalElements ?? skills.length;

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

      <div
        className={cn(
          skills.length === 0 || isLoading || error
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
            {skills.length === 0 ? (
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
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  {skills.map((skill) => (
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
                    onPrev={() => setPage((p) => p - 1)}
                    onNext={() => setPage((p) => p + 1)}
                    isFirst={data.first ?? true}
                    isLast={data.last ?? true}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export { SkillBrowser };
