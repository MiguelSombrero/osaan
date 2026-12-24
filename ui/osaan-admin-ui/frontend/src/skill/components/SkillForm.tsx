import AddIcon from '@mui/icons-material/Add';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { Box, Button, FormHelperText, Link, TextField, Typography } from '@mui/material';
import { useEffect, useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link as RouterLink } from 'react-router';
import { useSkillSearchParams } from '../hooks/useSkillSearchParams';
import { useCreateSkill } from '../hooks/useSkills';
import { useSkillNotice } from './SkillNotice';
import { SKILL_NAME_MAX_LENGTH } from '../skillName';

type FormData = { name: string };

export default function SkillForm() {
  const { t } = useTranslation();
  const fieldId = useId();
  const helpId = useId();
  const { searchTerm, updateSearch } = useSkillSearchParams();
  const { show, clear } = useSkillNotice();
  const create = useCreateSkill();

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitted },
  } = useForm<FormData>({
    defaultValues: { name: searchTerm },
    mode: 'onChange',
  });

  useEffect(() => {
    setValue('name', searchTerm);
  }, [searchTerm, setValue]);

  const onSubmit = (formData: FormData) => {
    const name = formData.name.trim();
    clear();
    create.mutate(
      { data: { name } },
      {
        onSuccess: () => {
          reset();
          updateSearch('');
          show({ kind: 'success', message: t('skillAdded', { name }) });
        },
        // A name that exists is shown at the field; anything else is not about the field
        onError: error => {
          if (error.status !== 409) {
            show({ kind: 'error', error, context: t('skillAddFailed', { name }) });
          }
        },
      }
    );
  };

  // Checked as it is saved: trimmed. The field is also the search, so emptying it is no mistake
  // until Lisää is pressed on it.
  const validate = {
    required: (value: string) => !!value.trim() || t('validation.skillNameRequired'),
    maxLength: (value: string) =>
      value.trim().length <= SKILL_NAME_MAX_LENGTH || t('validation.skillNameMaxLength'),
  };
  const nameError = errors.name?.type === 'required' && !isSubmitted ? undefined : errors.name;
  // A user's suggestion holds the name: the admin decides on it on its own page
  const awaitsReview = create.error?.problem.type === 'urn:osaan:problem:skill-awaits-review';
  const fieldError =
    nameError?.message ??
    (create.error?.status === 409
      ? t(awaitsReview ? 'error.skillAwaitsReview' : 'error.skillExists')
      : undefined);

  return (
    <Box
      component="form"
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      sx={{
        display: 'grid',
        columnGap: 2,
        rowGap: 0.75,
        alignItems: 'start',
        gridTemplateColumns: { xs: '1fr', sm: '1fr auto' },
        gridTemplateAreas: {
          xs: '"label" "field" "button" "help"',
          sm: '"label label" "field button" "help ."',
        },
        '& > .MuiButton-root': { mt: { xs: 1, sm: 0 } },
      }}
    >
      <Typography
        component="label"
        htmlFor={fieldId}
        variant="subtitle2"
        sx={{ gridArea: 'label', color: 'text.primary' }}
      >
        {t('skillSearch')}
      </Typography>
      <Controller
        name="name"
        control={control}
        rules={{ validate }}
        render={({ field }) => (
          <TextField
            {...field}
            fullWidth
            variant="outlined"
            placeholder={t('skillSearchPlaceholder')}
            error={!!fieldError}
            sx={{ gridArea: 'field' }}
            slotProps={{
              htmlInput: { id: fieldId, 'aria-describedby': fieldError ? helpId : undefined },
            }}
            onChange={e => {
              field.onChange(e);
              create.reset();
              clear();
              updateSearch(e.target.value);
            }}
          />
        )}
      />
      <Button
        variant="contained"
        type="submit"
        size="large"
        disabled={create.isPending || !!nameError}
        startIcon={<AddIcon />}
        sx={{ gridArea: 'button', minHeight: 48, whiteSpace: 'nowrap' }}
      >
        {t('add')}
      </Button>
      {/* The refusal is put into the page, so it is announced, and the field is described by it */}
      {fieldError && (
        <FormHelperText
          id={helpId}
          error
          role="alert"
          sx={{ gridArea: 'help', m: 0, fontSize: '0.875rem', lineHeight: '1.25rem' }}
        >
          <Box component="span" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            <ErrorOutlinedIcon fontSize="small" aria-hidden="true" />
            <span>
              {fieldError}
              {awaitsReview && !nameError && (
                <>
                  {' '}
                  <Link component={RouterLink} to="/suggested-skills">
                    {t('suggestedSkills')}
                  </Link>
                </>
              )}
            </span>
          </Box>
        </FormHelperText>
      )}
    </Box>
  );
}
