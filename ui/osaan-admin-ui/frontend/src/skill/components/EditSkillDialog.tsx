import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
} from '@mui/material';
import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { WaitingSkillDto } from '@/api/generated/admin-skills/admin-skills.schemas';
import type { ApiError } from '@/api/errors';
import { ApiErrorAlert } from '@/components/ApiErrorAlert';
import { decidedByAnother } from '../hooks/useDecisionOutcome';
import { SKILL_NAME_MAX_LENGTH } from '../skillName';

interface EditSkillDialogProps {
  open: boolean;
  skill: WaitingSkillDto | null;
  pending: boolean;
  /** Of the last approval */
  error: ApiError | null;
  onClose: () => void;
  /** The dialog has closed, and its fade is over */
  onExited: () => void;
  onApprove: (name: string) => void;
  /** The name changed, so what the server said about the old one no longer holds */
  onChange: () => void;
}

/** Corrects a waiting skill's name and approves it in one step. */
export function EditSkillDialog(props: EditSkillDialogProps) {
  const { t } = useTranslation();
  const titleId = useId();

  return (
    <Dialog
      open={props.open}
      onClose={() => !props.pending && props.onClose()}
      aria-labelledby={titleId}
      fullWidth
      maxWidth="xs"
      slotProps={{ transition: { onExited: props.onExited } }}
    >
      <DialogTitle id={titleId}>{t('editSuggested.title')}</DialogTitle>
      {/* A new form for each skill, so that it starts from that skill's name */}
      <EditSkillForm key={props.skill?.id} {...props} />
    </Dialog>
  );
}

function EditSkillForm({
  skill,
  pending,
  error,
  onClose,
  onApprove,
  onChange,
}: EditSkillDialogProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(skill?.name ?? '');
  const [submitted, setSubmitted] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  const trimmed = name.trim();
  const invalid = !trimmed
    ? t('validation.skillNameRequired')
    : trimmed.length > SKILL_NAME_MAX_LENGTH
      ? t('validation.skillNameMaxLength')
      : undefined;

  // The errors that are about the name; another admin's decision closes the dialog instead
  const taken = error?.status === 409 && !decidedByAnother(error);
  const refused = taken
    ? t('suggested.nameTaken', { name: trimmed })
    : error?.status === 400
      ? t('error.validation')
      : undefined;
  const fieldError = (submitted ? invalid : undefined) ?? refused;
  const failure = error && !refused && !decidedByAnother(error) ? error : null;

  useEffect(() => {
    if (refused) field.current?.focus();
  }, [refused]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!invalid) onApprove(trimmed);
  };

  return (
    <form onSubmit={submit} noValidate>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        {failure && (
          <ApiErrorAlert
            error={failure}
            context={t('suggested.approveFailed', { name: skill?.name })}
          />
        )}
        <DialogContentText>{t('editSuggested.original', { name: skill?.name })}</DialogContentText>
        <TextField
          label={t('skillName')}
          value={name}
          inputRef={field}
          autoFocus
          fullWidth
          onFocus={event => event.target.select()}
          onChange={event => {
            setName(event.target.value);
            onChange();
          }}
          error={!!fieldError}
          helperText={fieldError}
          // Typing drops what the running request was to be told, its success included
          slotProps={{ htmlInput: { readOnly: pending }, formHelperText: { role: 'alert' } }}
        />
      </DialogContent>
      <DialogActions sx={{ flexWrap: 'wrap', gap: 1, px: 3, pb: 2.5 }}>
        <Button variant="outlined" color="secondary" onClick={onClose} disabled={pending}>
          {t('cancel')}
        </Button>
        <Button type="submit" variant="contained" disabled={pending} sx={{ ml: '0 !important' }}>
          {t('editSuggested.confirm')}
        </Button>
      </DialogActions>
    </form>
  );
}
