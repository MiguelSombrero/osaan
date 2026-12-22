'use client';

import { useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import NotFound from '@/app/not-found';
import type { ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { getProjectResponseMemberCountMax } from '@/api/generated/zod/projects';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { Button, ErrorState } from '@/components/ui';
import { useProject } from '@/hooks/use-projects';
import { useProjectSkills, useProjectStaffing } from '@/hooks/use-project-staffing';
import { apiErrorMessage } from '@/lib/api-error-message';
import { AddProjectMemberDialog } from './add-project-member-dialog';
import { EditProjectDialog } from './create-project-dialog';
import { DeleteProjectDialog } from './delete-project-dialog';
import { ProjectNotice } from './project-feedback';
import { ProjectRoster } from './project-roster';
import { ProjectSkillsOverview } from './project-skills';

export function ProjectDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const { data: project, error, isPending, refetch } = useProject(id);

  if (error?.status === 404 || error?.status === 400) return <NotFound />;
  if (project) return <LoadedProjectDetail key={id} project={project}
    reloadFailed={!!error} retryLoad={() => void refetch()} />;

  return (
    <AppShell header={<PageHeader title={t('projects.project')} />}>
      <ProjectListLink />
      <p role="status" className={isPending ? 'mt-4 text-sm text-muted' : 'sr-only'}>
        {isPending ? t('loading') : error ? t('projects.detailError') : ''}
      </p>
      {error && <ErrorState title={t('projects.detailError')} message={apiErrorMessage(error, t)} onRetry={() => void refetch()} />}
    </AppShell>
  );
}

function ProjectListLink() {
  const { t } = useTranslation();
  return (
    <Link className="inline-flex min-h-8 w-fit items-center gap-2 font-medium text-brand underline underline-offset-4" href="/projects">
      <span aria-hidden="true">←</span> {t('projects.title')}
    </Link>
  );
}

const headerButton = 'h-auto min-h-11 max-w-full border py-2 wrap-anywhere';

function LoadedProjectDetail({ project, reloadFailed, retryLoad }: {
  project: ProjectResponse;
  reloadFailed: boolean;
  retryLoad: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const notify = useContext(ProjectNotice);
  const [dialog, setDialog] = useState<'add' | 'edit' | 'delete'>();
  const [status, setStatus] = useState('');
  const rosterHeading = useRef<HTMLHeadingElement>(null);
  const moveFocus = useRef(false);
  const staffing = useProjectStaffing(project.id);
  const profiles = useProjectSkills(project.members.map((member) => member.employeeId).sort());
  const full = project.memberCount >= getProjectResponseMemberCountMax;

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    rosterHeading.current?.focus();
  }, [status]);

  function openDialog(next: 'add' | 'edit' | 'delete', opener: HTMLButtonElement) {
    // WebKit can leave the opener unfocused after a pointer click.
    opener.focus();
    setDialog(next);
  }

  function announceRosterChange(message: string) {
    moveFocus.current = true;
    setStatus(message);
  }

  return (
    <AppShell header={<PageHeader title={project.name} subtitle={t('projects.freePlaces', { count: getProjectResponseMemberCountMax - project.memberCount })}
      action={<div className="flex flex-wrap gap-2">
        <Button variant="accent" className={headerButton} disabled={full} onClick={(event) => openDialog('add', event.currentTarget)}>{t('projects.addMember')}</Button>
        <Button variant="frame" className={headerButton + ' border-frame-text'} onClick={(event) => openDialog('edit', event.currentTarget)}>{t('projects.editDetails')}</Button>
        <Button variant="danger" className={headerButton + ' border-error-soft'} onClick={(event) => openDialog('delete', event.currentTarget)}>{t('projects.delete')}</Button>
      </div>} />}>
      <div className="grid gap-4 wrap-anywhere md:gap-6">
        <ProjectListLink />
        <p role="status" className="sr-only">{status}</p>
        <p role="alert" className="text-sm text-error empty:sr-only">{reloadFailed ? t('projects.detailError') : ''}</p>
        {reloadFailed && <div><Button variant="secondary" onClick={retryLoad}>{t('retryAction')}</Button></div>}
        <ProjectSkillsOverview profiles={profiles.data} pending={project.members.length > 0 && profiles.isPending}
          failed={profiles.isError} retry={() => void profiles.refetch()} />
        <ProjectRoster members={project.members} count={project.memberCount} full={full} profiles={profiles.data}
          headingRef={rosterHeading} onStaleProject={staffing.refreshProject}
          onChange={async (member, allocation) => {
            await staffing.change.mutateAsync({ projectId: project.id, employeeId: member.employeeId, data: { allocation } });
            setStatus(t('projects.allocationSaved', { name: member.firstName + ' ' + member.lastName }));
          }}
          onRemove={async (member) => {
            await staffing.remove.mutateAsync({ projectId: project.id, employeeId: member.employeeId });
            announceRosterChange(t('projects.memberRemoved', { name: member.firstName + ' ' + member.lastName }));
          }} />
        <section className="grid gap-3 rounded-card bg-surface p-5 shadow-card md:p-6">
          <h2 className="font-display text-2xl font-semibold text-brand">{t('projects.description')}</h2>
          <p className="wrap-anywhere whitespace-pre-wrap">{project.description || t('projects.noDescription')}</p>
        </section>
      </div>
      {dialog === 'add' && <AddProjectMemberDialog members={project.members} full={full} onClose={() => setDialog(undefined)}
        saving={staffing.add.isPending} onStaleProject={staffing.refreshProject} onAdd={async (person, allocation) => {
          await staffing.add.mutateAsync({ projectId: project.id, data: { employeeId: person.id, allocation } });
          setDialog(undefined);
          announceRosterChange(t('projects.memberAdded', { name: person.firstName + ' ' + person.lastName }));
        }} />}
      {dialog === 'edit' && <EditProjectDialog project={project} onClose={() => setDialog(undefined)} onSaved={() => {
        setDialog(undefined);
        setStatus(t('projects.detailsSaved'));
      }} />}
      {dialog === 'delete' && <DeleteProjectDialog id={project.id} name={project.name} onClose={() => setDialog(undefined)} onDeleted={() => {
        notify(t('projects.deleted'));
        router.replace('/projects');
      }} />}
    </AppShell>
  );
}
