'use client';

import { useCallback, useId, useRef, type FormEventHandler } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/fetcher';
import { useCreateProject } from '@/api/generated/projects/projects';
import type { BffProblem, ProjectRequest, ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { createProjectBodyDescriptionMax } from '@/api/generated/zod/projects';
import { Button, Modal } from '@/components/ui';
import { apiErrorMessage } from '@/lib/api-error-message';
import { projectDraftSchema, projectNameMax } from '@/lib/validation/schemas/project.schema';

const fieldClasses = 'min-h-11 w-full rounded-field border border-control bg-surface px-3 py-2';
const duplicateName = 'urn:osaan:problem:project-name-duplicate';

export function CreateProjectDialog({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: (project: ProjectResponse) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const mutation = useCreateProject();
  const submitting = useRef(false);
  const { register, handleSubmit, setFocus, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<ProjectRequest>({
    resolver: zodResolver(projectDraftSchema),
    defaultValues: { name: '', description: '' },
  });

  const isSaving = isSubmitting || mutation.isPending;
  const focusName = useCallback(() => setFocus('name'), [setFocus]);
  async function save(data: ProjectRequest) {
    let created: ProjectResponse;
    try {
      created = await mutation.mutateAsync({ data });
    } catch (error) {
      if (mutationErrorType(error) === duplicateName) {
        setError('name', { type: 'duplicate' }, { shouldFocus: true });
      } else {
        setError('root', { message: apiErrorMessage(error, t) });
      }
      return;
    }
    onCreated(created);
  }

  const submit: FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    try {
      await handleSubmit(save)(event);
    } finally {
      submitting.current = false;
    }
  };

  const nameError = errors.name?.type === 'duplicate' ? t('projects.duplicateName')
    : errors.name?.type === 'too_big' ? t('projects.nameLimit', { count: projectNameMax })
    : errors.name && t('projects.nameRequired');

  return (
    <Modal open onClose={onClose} dismissible={!isSaving} title={t('projects.newProject')}
      onOpen={focusName}
      className="w-[calc(100%-2rem)] max-w-xl">
      <form className="grid gap-4 wrap-anywhere" onSubmit={submit} noValidate>
        <div className="grid gap-1">
          <label className="font-medium" htmlFor={id + '-name'}>{t('projects.name')}</label>
          <input id={id + '-name'} className={fieldClasses} maxLength={projectNameMax} required
            readOnly={isSaving} aria-invalid={Boolean(nameError)} aria-describedby={id + '-name-error'}
            {...register('name', { onChange: () => clearErrors('name') })} />
          <p id={id + '-name-error'} className="text-sm text-error" role="alert">{nameError}</p>
        </div>
        <div className="grid gap-1">
          <label className="font-medium" htmlFor={id + '-description'}>{t('projects.description')} <span className="text-sm text-muted">({t('projects.optional')})</span></label>
          <textarea id={id + '-description'} className={fieldClasses} rows={3} maxLength={createProjectBodyDescriptionMax}
            readOnly={isSaving} aria-invalid={Boolean(errors.description)}
            aria-describedby={id + '-description-hint ' + id + '-description-error'}
            {...register('description')} />
          <p id={id + '-description-hint'} className="text-sm text-muted">{t('projects.descriptionLimit', { count: createProjectBodyDescriptionMax })}</p>
          <p id={id + '-description-error'} className="sr-only" role="alert">
            {errors.description && t('projects.descriptionLimit', { count: createProjectBodyDescriptionMax })}
          </p>
        </div>
        <p role="status" className="sr-only">{isSaving ? t('projects.saving') : ''}</p>
        <p role="alert" className="text-sm text-error empty:sr-only">{errors.root?.message}</p>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" className="h-auto min-h-11 max-w-full py-2" loading={isSaving}>{t(isSaving ? 'projects.saving' : 'projects.create')}</Button>
          <Button type="button" className="h-auto min-h-11 max-w-full py-2" variant="secondary" disabled={isSaving} onClick={onClose}>{t('cancel')}</Button>
        </div>
      </form>
    </Modal>
  );
}

function mutationErrorType(error: unknown) {
  if (error instanceof ApiError) return (error.data as BffProblem | undefined)?.type;
}
