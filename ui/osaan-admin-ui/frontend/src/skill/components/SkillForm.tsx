import AddIcon from '@mui/icons-material/Add';
import { Box, Button, TextField } from '@mui/material';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useSkillSearchParams } from '../hooks/useSkillSearchParams';
import { useCreateSkill } from '@/api/generated/admin-skills/admin-skills';
import { getGetSkillsQueryKey, useGetSkills } from '@/api/generated/skills/skills';
import { ApiErrorAlert } from '@/components/ApiErrorAlert';

type FormData = { name: string };

// Validation constants
const SKILL_NAME_MIN_LENGTH = 1;
const SKILL_NAME_MAX_LENGTH = 50;

export default function SkillForm() {
  const { t } = useTranslation();
  const { searchTerm, updateSearch, params } = useSkillSearchParams();

  // The same parameters as SkillList, so both share one cached query
  const { data } = useGetSkills(params);
  const queryClient = useQueryClient();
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
    formState: { errors },
  } = useForm<FormData>({
    defaultValues: { name: searchTerm },
    mode: 'onChange',
  });

  // Sync hook searchTerm to form input (one-way sync from URL/Store to Input)
  useEffect(() => {
    setValue('name', searchTerm);
  }, [searchTerm, setValue]);

  const onSubmit = (formData: FormData) => {
    const trimmedName = formData.name.trim();
    if (trimmedName) {
      create.mutate(
        { data: { name: trimmedName } },
        {
          onSuccess: () => {
            reset();
            updateSearch('');
          },
        }
      );
    }
  };

  const isExactMatch = data?.skills?.some(
    skill => skill.name.toLowerCase() === searchTerm.trim().toLowerCase()
  );

  return (
    <>
      {create.error && <ApiErrorAlert error={create.error} onClose={() => create.reset()} />}
      <Box
        component="form"
        onSubmit={handleSubmit(onSubmit)}
        sx={{ display: 'flex', gap: 2, alignItems: 'flex-start' }}
      >
        <Controller
          name="name"
          control={control}
          rules={{
            required: t('validation.skillNameRequired'),
            minLength: {
              value: SKILL_NAME_MIN_LENGTH,
              message: t('validation.skillNameMinLength'),
            },
            maxLength: {
              value: SKILL_NAME_MAX_LENGTH,
              message: t('validation.skillNameMaxLength'),
            },
          }}
          render={({ field }) => (
            <TextField
              {...field}
              label={t('skillName')}
              fullWidth
              variant="outlined"
              placeholder={t('skillName')}
              error={!!errors.name}
              helperText={errors.name?.message}
              onChange={e => {
                field.onChange(e);
                updateSearch(e.target.value);
              }}
              slotProps={{
                formHelperText: {
                  sx: { color: 'error.main' },
                },
              }}
            />
          )}
        />
        <Button
          variant="contained"
          type="submit"
          size="large"
          disabled={create.isPending || isExactMatch || !!errors.name}
          startIcon={<AddIcon />}
          sx={{ height: 56, px: 4, whiteSpace: 'nowrap' }}
        >
          {t('add')}
        </Button>
      </Box>
    </>
  );
}
