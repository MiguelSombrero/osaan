import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { WaitingSkillDto } from '@/api/generated/admin-skills/admin-skills.schemas';
import type { ApiError } from '@/api/errors';
import { ApiErrorAlert } from '@/components/ApiErrorAlert';
import { decidedByAnother } from '../hooks/useDecisionOutcome';

interface RejectSkillDialogProps {
  open: boolean;
  skill: WaitingSkillDto | null;
  pending: boolean;
  /** Of the last rejection */
  error: ApiError | null;
  onClose: () => void;
  /** The dialog has closed, and its fade is over */
  onExited: () => void;
  onReject: () => void;
}

export function RejectSkillDialog({
  open,
  skill,
  pending,
  error,
  onClose,
  onReject,
  onExited,
}: RejectSkillDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <Dialog
      open={open}
      onClose={() => !pending && onClose()}
      aria-labelledby={titleId}
      slotProps={{ transition: { onExited } }}
    >
      <DialogTitle id={titleId}>{t('rejectSkill.title')}</DialogTitle>
      <DialogContent>
        {error && !decidedByAnother(error) && (
          <ApiErrorAlert
            error={error}
            context={t('suggested.rejectFailed', { name: skill?.name })}
          />
        )}
        <DialogContentText>{t('rejectSkill.message', { name: skill?.name })}</DialogContentText>
      </DialogContent>
      <DialogActions>
        {/* The safe choice has the focus when the dialog opens */}
        <Button variant="outlined" color="secondary" autoFocus onClick={onClose} disabled={pending}>
          {t('cancel')}
        </Button>
        <Button variant="contained" color="error" onClick={onReject} disabled={pending}>
          {t('rejectSkill.confirm', { name: skill?.name })}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
