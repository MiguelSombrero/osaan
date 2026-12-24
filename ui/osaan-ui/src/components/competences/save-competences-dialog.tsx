'use client';

import { useTranslation } from 'react-i18next';
import { Modal, Button } from '@/components/ui';
import type { SelectedSkill } from '@/hooks/use-competence-selection';
import type { Rating } from '@/types/rating';

interface SaveCompetencesDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  selection: Map<string, SelectedSkill>;
  isSaving: boolean;
  error?: string | null;
}

function SaveCompetencesDialog({
  open,
  onClose,
  onConfirm,
  selection,
  isSaving,
  error,
}: SaveCompetencesDialogProps) {
  const { t } = useTranslation();

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!isSaving}
      title={t('confirmSave')}
      description={t('confirmSaveDescription')}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose} disabled={isSaving}>
            {t('cancel')}
          </Button>
          <Button variant="primary" size="md" onClick={onConfirm} loading={isSaving} disabled={selection.size === 0}>
            {isSaving ? t('savingProfile') : t('saveProfile')}
          </Button>
        </>
      }
    >
      <div className="space-y-2 max-h-64 overflow-y-auto">
        {Array.from(selection, ([id, skill]) => {
          const rating = skill.rating as Rating;
          return (
            <div
              key={id}
              className="flex items-center justify-between py-2 px-3 rounded-field bg-tint border border-line"
            >
              <span className="text-sm font-medium text-foreground font-sans">
                {skill.name}
              </span>
              <span className="text-xs font-mono text-action font-medium" suppressHydrationWarning>
                {rating} — {t(`rating${rating}`)}
              </span>
            </div>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-error font-sans">{error}</p>
      )}
    </Modal>
  );
}

export { SaveCompetencesDialog };
