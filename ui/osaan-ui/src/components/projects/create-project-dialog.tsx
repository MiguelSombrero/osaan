'use client';

import { useCallback, useId, useRef, type FormEventHandler } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslation } from 'react-i18next';
import type { ProjectRequest, ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { createProjectBodyDescriptionMax } from '@/api/generated/zod/projects';
import { Button, Modal } from '@/components/ui';
import { useCreateProject, useEditProject } from '@/hooks/use-projects';
import { projectProblem } from '@/components/projects/project-problem';
import { apiErrorMessage } from '@/lib/api-error-message';
import { projectDraftSchema, projectNameMax } from '@/lib/validation/schemas/project.schema';

const fieldClasses = 'min-h-11 w-full rounded-field border border-control bg-surface px-3 py-2';
const duplicateName = 'urn:osaan:problem:project-name-duplicate';

export function CreateProjectDialog({ onClose, onCreated }: {
  onClose: () => void;
  onCreated: (project: ProjectResponse) => void;
}) {
  const mutation = useCreateProject();
  return <ProjectDetailsDialog onClose={onClose} onSaved={onCreated} save={(data) => mutation.mutateAsync({ data })} />;
}

export function EditProjectDialog({ project, onClose, onSaved }: {
  project: ProjectResponse;
  onClose: () => void;
  onSaved: (project: ProjectResponse) => void;
}) {
  const mutation = useEditProject();
  return <ProjectDetailsDialog project={project} onClose={onClose} onSaved={onSaved}
    save={(data) => mutation.mutateAsync({ id: project.id, data })} />;
}

function ProjectDetailsDialog({ project, onClose, onSaved, save }: {
  project?: ProjectResponse;
  onClose: () => void;
  onSaved: (project: ProjectResponse) => void;
  save: (data: ProjectRequest) => Promise<ProjectResponse>;
}) {
  const { t } = useTranslation();
  const id = useId();
  const submitting = useRef(false);
  const { register, handleSubmit, setFocus, setError, clearErrors, formState: { errors, isSubmitting } } = useForm<ProjectRequest>({
    resolver: zodResolver(projectDraftSchema),
    defaultValues: { name: project?.name ?? '', description: project?.description ?? '' },
  });

  const isSaving = isSubmitting;
  const focusName = useCallback(() => setFocus('name'), [setFocus]);
  async function saveDetails(data: ProjectRequest) {
    let saved: ProjectResponse;
    try {
      saved = await save(data);
    } catch (error) {
      if (projectProblem(error) === duplicateName) {
        setError('name', { type: 'duplicate' }, { shouldFocus: true });
      } else {
        setError('root', { message: apiErrorMessage(error, t) });
      }
      return;
    }
    onSaved(saved);
  }

  const submit: FormEventHandler<HTMLFormElement> = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    try {
      await handleSubmit(saveDetails)(event);
    } finally {
      submitting.current = false;
    }
  };

  const nameError = errors.name?.type === 'duplicate' ? t('projects.duplicateName')
    : errors.name?.type === 'too_big' ? t('projects.nameLimit', { count: projectNameMax })
    : errors.name && t('projects.nameRequired');

  return (
    <Modal open onClose={onClose} dismissible={!isSaving} title={t(project ? 'projects.editDetails' : 'projects.newProject')}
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
          <Button type="submit" className="h-auto min-h-11 max-w-full py-2" loading={isSaving}>{t(isSaving ? 'projects.saving' : project ? 'projects.save' : 'projects.create')}</Button>
          <Button type="button" className="h-auto min-h-11 max-w-full py-2" variant="secondary" disabled={isSaving} onClick={onClose}>{t('cancel')}</Button>
        </div>
      </form>
    </Modal>
  );
}
