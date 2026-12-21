'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { getGetProjectQueryKey, getListProjectsQueryKey, useListProjects } from '@/api/generated/projects/projects';
import type { ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { Icon } from '@/components/layout/icon';
import { CreateProjectDialog } from '@/components/projects/create-project-dialog';
import { ProjectNotice } from '@/components/projects/project-feedback';
import { Button, EmptyState, ErrorState } from '@/components/ui';
import { apiErrorMessage } from '@/lib/api-error-message';

export default function ProjectsPage() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const queryClient = useQueryClient();
  const announce = useContext(ProjectNotice);
  const [creating, setCreating] = useState(false);
  const list = useListProjects();
  const projects = list.data?.slice().sort((a, b) => a.name.localeCompare(b.name, i18n.language));
  const status = list.isPending ? t('loading')
    : list.isError ? t('projects.listError')
    : t('projects.count', { count: projects?.length ?? 0 });

  function openCreatedProject(project: ProjectResponse) {
    queryClient.setQueryData(getGetProjectQueryKey(project.id), project);
    void queryClient.invalidateQueries({ queryKey: getListProjectsQueryKey() });
    setCreating(false);
    announce(t('projects.created'));
    router.push('/projects/' + project.id);
  }

  return (
    <AppShell header={<PageHeader title={t('projects.title')} subtitle={t('projects.subtitle')} action={
      <Button variant="accent" size="lg" className="h-auto min-h-11 max-w-full wrap-anywhere px-4 py-2" leftIcon={<Icon name="add" />} aria-haspopup="dialog" onClick={() => { announce(''); setCreating(true); }}>
        {t('projects.create')}
      </Button>
    } />}>
      <section className="wrap-anywhere rounded-card bg-surface p-5 shadow-card md:p-6" aria-labelledby="own-projects">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="own-projects" className="font-display text-2xl font-semibold text-brand">{t('projects.own')}</h2>
          <p role="status" className={list.isPending || (list.isSuccess && projects?.length) ? 'text-sm text-muted' : 'sr-only'}>{status}</p>
        </div>
        {list.isError ? (
          <ErrorState title={t('projects.listError')} message={apiErrorMessage(list.error, t)} onRetry={() => void list.refetch()} />
        ) : list.isSuccess && (projects?.length ? (
          <ul className="mt-3 divide-y divide-line">
            {projects.map((project) => (
              <li key={project.id}>
                <Link href={'/projects/' + project.id}
                  className="group grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-md p-2 hover:bg-tint md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto_auto] md:gap-x-6">
                  <span className="wrap-anywhere font-display font-semibold text-brand group-hover:underline">{project.name}</span>
                  <span className="col-span-2 row-start-2 wrap-anywhere text-sm text-muted md:col-span-1 md:row-auto">
                    {project.members.length ? project.members.map(({ firstName, lastName }) => firstName + ' ' + lastName).join(', ') : t('projects.noMembers')}
                  </span>
                  <span className="text-sm">{t('projects.places', { count: project.memberCount })}</span>
                  <Icon name="arrow" className="hidden text-brand md:block" />
                </Link>
              </li>
            ))}
          </ul>
        ) : <EmptyState title={t('projects.empty')} />)}
      </section>
      {creating && <CreateProjectDialog onClose={() => setCreating(false)} onCreated={openCreatedProject} />}
    </AppShell>
  );
}
