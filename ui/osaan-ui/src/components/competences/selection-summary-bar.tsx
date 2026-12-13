'use client';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';

interface SelectionSummaryBarProps {
  selectedCount: number;
  unratedCount: number;
  onSave: () => void;
  isSaving: boolean;
}

function SelectionSummaryBar({
  selectedCount,
  unratedCount,
  onSave,
  isSaving,
}: SelectionSummaryBarProps) {
  const { t } = useTranslation();
  const readyToSave = selectedCount > 0 && unratedCount === 0;

  return (
    <div
      className={cn(
        'fixed bottom-[var(--bottom-nav)] left-0 right-0 z-30 pb-3',
        'transition-[translate,opacity] duration-200 ease-out',
        selectedCount > 0 ? 'translate-y-0' : 'pointer-events-none translate-y-full opacity-0'
      )}
      role="status"
      data-save-bar={selectedCount > 0 ? 'open' : 'closed'}
      aria-live="polite"
    >
      <div className="max-w-7xl mx-auto px-[var(--page-x)]">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border-2 border-brand bg-surface px-4 py-3 shadow-lifted">
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-foreground font-sans">
              {selectedCount === 1
                ? t('selectedSkillsCountSingle', { count: selectedCount })
                : t('selectedSkillsCount', { count: selectedCount })}
            </span>
            {unratedCount > 0 && (
              <span className="text-sm text-action font-sans">
                {unratedCount === 1
                  ? t('unratedSkillsWarningSingle', { count: unratedCount })
                  : t('unratedSkillsWarning', { count: unratedCount })}
              </span>
            )}
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={onSave}
            disabled={!readyToSave}
            loading={isSaving}
          >
            {isSaving ? t('savingProfile') : t('saveProfile')}
          </Button>
        </div>
      </div>
    </div>
  );
}

export { SelectionSummaryBar };
