import AddIcon from '@mui/icons-material/Add';
import ErrorOutlinedIcon from '@mui/icons-material/ErrorOutlined';
import { Box, Button, FormHelperText, TextField, Typography } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useSkillSearchParams } from '../hooks/useSkillSearchParams';
import { useCreateSkill } from '@/api/generated/admin-skills/admin-skills';
import { getGetSkillsQueryKey } from '@/api/generated/skills/skills';
import { useSkillNotice } from './SkillNotice';

type FormData = { name: string };

const SKILL_NAME_MAX_LENGTH = 50;

export default function SkillForm() {
  const { t } = useTranslation();
  const fieldId = useId();
  const helpId = useId();
  const { searchTerm, updateSearch } = useSkillSearchParams();
  const queryClient = useQueryClient();
  const { show, clear } = useSkillNotice();
  const create = useCreateSkill({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetSkillsQueryKey() }),
    },
  });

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
  const fieldError =
    nameError?.message ?? (create.error?.status === 409 ? t('error.skillExists') : undefined);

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
              htmlInput: { id: fieldId, 'aria-describedby': helpId },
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
        sx={{ gridArea: 'button', height: 48, whiteSpace: 'nowrap' }}
      >
        {t('add')}
      </Button>
      {/* The refusal is put into the page, so it is announced, and the field is described by it */}
      <FormHelperText
        id={helpId}
        error={!!fieldError}
        role={fieldError ? 'alert' : undefined}
        sx={{ gridArea: 'help', m: 0, fontSize: '0.875rem', lineHeight: '1.25rem' }}
      >
        {fieldError ? (
          <Box component="span" sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
            <ErrorOutlinedIcon fontSize="small" aria-hidden="true" />
            {fieldError}
          </Box>
        ) : (
          t('skillSearchHint')
        )}
      </FormHelperText>
    </Box>
  );
}
