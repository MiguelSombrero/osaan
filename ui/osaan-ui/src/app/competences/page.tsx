'use client';

import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/fetcher';
import { apiErrorMessage } from '@/lib/api-error-message';
import { cn } from '@/lib/cn';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import {
  SkillBrowser,
  SelectionSummaryBar,
  SaveCompetencesDialog,
  CompetenceProfilePanel,
} from '@/components/competences';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { useCompetenceSelection } from '@/hooks/use-competence-selection';
import { useSaveCompetences, useCompetences } from '@/hooks/use-competences';
import { useInvalidateSkills } from '@/hooks/use-skills';
import { useTransient } from '@/hooks/use-transient';
import type { Rating } from '@/types/rating';

export const dynamic = 'force-dynamic';

export default function CompetencesPage() {
  const { t } = useTranslation();
  const { selected, toggle, select, deselect, setRating, clear, selectedCount, unratedCount } =
    useCompetenceSelection();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [notice, showNotice] = useTransient<
    | { kind: 'saved' }
    | { kind: 'ratingUpdated'; skillName: string; rating: Rating }
    | { kind: 'removed'; skillName: string }
  >();

  const saveMutation = useSaveCompetences();
  const invalidateSkills = useInvalidateSkills();
  // Skills found to be gone from the catalogue when a save was refused
  const [removed, setRemoved] = useState<string[]>([]);
  // Not `isPending`: it renders a timer late, after the request has left, and Escape in between would close the dialog
  const [isSaving, setIsSaving] = useState(false);
  const { data: profileData, isLoading: profileLoading, error: profileError } = useCompetences();
  const competences = profileData?.competences ?? [];
  const owned = new Map(competences.map((c) => [c.skillName, c.rating]));

  const handleRatingUpdated = (skillName: string, rating: Rating) => {
    showNotice({ kind: 'ratingUpdated', skillName, rating }, 3000);
  };

  const handleDeleted = (skillName: string) => {
    showNotice({ kind: 'removed', skillName }, 3000);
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

    setIsSaving(true);
    try {
      await saveMutation.mutateAsync({ data: competences });
      setDialogOpen(false);
      clear();
      showNotice({ kind: 'saved' }, 3000);
    } catch (err) {
      // A chosen skill may have been rejected since it was chosen: take it off, or no save succeeds
      const problem = err instanceof ApiError && err.status === 404 ? err.data : undefined;
      const gone = problem?.type === 'urn:osaan:problem:unknown-skill' && Array.isArray(problem.missingSkillIds)
        ? Array.from(selected.keys()).filter((id) => problem.missingSkillIds.includes(id))
        : [];
      if (gone.length > 0) {
        void invalidateSkills();
        deselect(gone);
        setRemoved((earlier) => [...earlier, ...gone]);
        const names = gone.map((id) => selected.get(id)?.name).join(', ');
        setSaveError(t('selectedSkillsGone', { names }));
      } else {
        setSaveError(apiErrorMessage(err, t));
      }
    } finally {
      setIsSaving(false);
    }
  };

  const noticeBox = notice && (
    <Notice>
      {notice.kind === 'saved' && t('profileSaved')}
      {notice.kind === 'removed' && t('competenceRemoved', { skillName: notice.skillName })}
      {notice.kind === 'ratingUpdated' &&
        t('ratingUpdated', { skillName: notice.skillName, ratingLabel: t(`rating${notice.rating}`) })}
    </Notice>
  );

  const panel = (heading: boolean) => (
    <CompetenceProfilePanel
      profile={profileData}
      isLoading={profileLoading}
      error={profileError instanceof Error ? profileError : null}
      onRatingUpdated={handleRatingUpdated}
      onDeleted={handleDeleted}
      heading={heading}
    />
  );

  return (
    <AppShell
      bleed
      header={
        <PageHeader
          title={t('mySkills')}
          subtitle={t('browseSkills')}
          action={
            <Button variant="accent" size="lg" className="md:hidden" onClick={() => setSheetOpen(true)}>
              {profileData
                ? t('yourCompetencesCount', { count: competences.length })
                : t('yourCompetences')}
            </Button>
          }
        />
      }
    >
      {/* Always there, so that a screen reader announces what appears in it. Fixed, so that it
          is seen however far the page is scrolled */}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
        {!sheetOpen && noticeBox}
      </div>

      <div className="flex flex-1">
        <div className="w-[22rem] shrink-0 border-r border-line bg-surface max-md:hidden">
          {/* The room below is for the save bar, which would cover the last rows */}
          <div
            className={cn(
              'sticky top-0 max-h-dvh overflow-y-auto pb-6',
              selectedCount > 0 && 'pb-28 scroll-pb-28'
            )}
          >
            {panel(true)}
          </div>
        </div>

        <div className={cn('min-w-0 flex-1 px-[var(--page-x)] py-6', selectedCount > 0 && 'pb-28')}>
          <div className="mx-auto max-w-4xl">
            {/* On a phone the panel, and its error, are behind the button above */}
            {profileError && (
              <p role="alert" className="mb-4 text-sm text-error font-sans md:hidden">
                {t('profileLoadError')}
              </p>
            )}
            <div className="mb-3">
              <h2 className="font-display text-lg font-semibold leading-tight">
                {t('browseAndAdd')}
              </h2>
              <p className="text-sm text-muted font-sans mt-0.5">{t('browseAndAddHint')}</p>
            </div>
            <SkillBrowser
              selectedSkills={selected}
              owned={owned}
              onToggle={toggle}
              onSelect={select}
              removed={removed}
              onRate={setRating}
            />
          </div>
        </div>
      </div>

      <Modal
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={t('yourCompetences')}
        className="mb-0 max-h-[88dvh] max-w-full rounded-b-none"
        bodyClassName="p-0"
      >
        {/* The page's own region is behind the open dialog, where it is not announced. Above the
            sheet, so that no row moves as the notice comes and goes */}
        <div role="status" className="pointer-events-none fixed inset-x-0 top-3 flex justify-center px-4">
          {noticeBox}
        </div>
        {panel(false)}
      </Modal>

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
        isSaving={isSaving}
        error={saveError}
      />
    </AppShell>
  );
}
