'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiErrorMessage } from '@/lib/api-error-message';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import {
  SkillBrowser,
  SelectionSummaryBar,
  SaveCompetencesDialog,
  CompetenceProfilePanel,
} from '@/components/competences';
import { useCompetenceSelection } from '@/hooks/use-competence-selection';
import { useSaveCompetences, useCompetences } from '@/hooks/use-competences';
import { useTransient } from '@/hooks/use-transient';
import type { Rating } from '@/types/rating';

// Force dynamic rendering - disable static generation
export const dynamic = 'force-dynamic';

export default function CompetencesPage() {
  const { t } = useTranslation();
  const { selected, toggle, setRating, clear, selectedCount, unratedCount } =
    useCompetenceSelection();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, showNotice] = useTransient<
    { kind: 'saved' } | { kind: 'ratingUpdated'; skillName: string; rating: Rating }
  >();

  const saveMutation = useSaveCompetences();
  const { data: profileData, isLoading: profileLoading, error: profileError } = useCompetences();

  const handleRatingUpdated = (skillName: string, rating: Rating) => {
    showNotice({ kind: 'ratingUpdated', skillName, rating }, 3000);
  };

  const handleSave = () => {
    setSaveError(null);
    setDialogOpen(true);
  };

  const handleConfirmSave = async () => {
    const competences = Array.from(selected.entries()).map(([skillId, skill]) => ({
      skillId,
      rating: skill.rating as Rating,
    }));

    try {
      await saveMutation.mutateAsync({ data: competences });
      setDialogOpen(false);
      clear();
      showNotice({ kind: 'saved' }, 3000);
    } catch (err) {
      setSaveError(apiErrorMessage(err, t));
    }
  };

  return (
    <AppShell>
      <PageHeader
        title={t('mySkills')}
        subtitle={t('browseSkills')}
      />

      {notice?.kind === 'saved' && (
        <div className="mb-6 flex items-center gap-2 px-4 py-3 bg-success-light text-success border border-green-200 rounded-md text-sm font-medium font-sans">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          {t('profileSaved')}
        </div>
      )}

      {notice?.kind === 'ratingUpdated' && (
        <div className="mb-6 flex items-center gap-2 px-4 py-3 bg-success-light text-success border border-green-200 rounded-md text-sm font-medium font-sans">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          {t('ratingUpdated', {
            skillName: notice.skillName,
            ratingLabel: t(`rating${notice.rating}`),
          })}
        </div>
      )}

      {/* Two-column layout: profile on left (sticky), skill browser on right */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] gap-6 items-start">
        {/* Left: Competence Profile — sticky so it stays visible while browsing skills */}
        <div className="lg:sticky lg:top-6">
          <CompetenceProfilePanel
            profile={profileData}
            isLoading={profileLoading}
            error={profileError instanceof Error ? profileError : null}
            onRatingUpdated={handleRatingUpdated}
          />
        </div>

        {/* Right: Skill browser */}
        <div className={selectedCount > 0 ? 'pb-20' : ''}>
          <div className="mb-3">
            <h2 className="font-display text-lg font-semibold text-stone-950 leading-tight">
              {t('browseAndAdd')}
            </h2>
            <p className="text-sm text-stone-500 font-sans mt-0.5">{t('browseAndAddHint')}</p>
          </div>
          <SkillBrowser
            selectedSkills={selected}
            onToggle={toggle}
            onRate={setRating}
          />
        </div>
      </div>

      <SelectionSummaryBar
        selectedCount={selectedCount}
        unratedCount={unratedCount}
        onSave={handleSave}
        isSaving={saveMutation.isPending}
      />

      <SaveCompetencesDialog
        open={dialogOpen}
        onClose={() => {
          setDialogOpen(false);
          setSaveError(null);
        }}
        onConfirm={handleConfirmSave}
        selection={selected}
        isSaving={saveMutation.isPending}
        error={saveError}
      />
    </AppShell>
  );
}
