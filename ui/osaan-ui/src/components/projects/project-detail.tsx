'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useGetProject } from '@/api/generated/projects/projects';
import NotFound from '@/app/not-found';
import { AppShell } from '@/components/layout/app-shell';
import { PageHeader } from '@/components/layout/page-header';
import { ErrorState } from '@/components/ui';
import { apiErrorMessage } from '@/lib/api-error-message';

export function ProjectDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const { data: project, error, isPending, refetch } = useGetProject(id);

  if (error?.status === 404 || error?.status === 400) return <NotFound />;

  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' });
  return (
    <AppShell header={<PageHeader title={project?.name ?? t('projects.project')} />}>
      <div className="grid max-w-3xl gap-4 wrap-anywhere md:gap-6">
        <div>
          <Link className="inline-flex min-h-7 items-center gap-2 font-medium text-brand underline underline-offset-4" href="/projects">
            <span aria-hidden="true">←</span> {t('projects.title')}
          </Link>
        </div>
        <p role="status" className={isPending ? 'text-sm text-muted' : 'sr-only'}>
          {isPending ? t('loading') : error ? t('projects.detailError') : t('projects.loaded', { name: project?.name })}
        </p>
        {error ? (
          <ErrorState title={t('projects.detailError')} message={apiErrorMessage(error, t)} onRetry={() => void refetch()} />
        ) : project && (
          <>
            <section className="grid gap-3 rounded-card bg-surface p-5 shadow-card md:p-6">
              <h2 className="font-display text-2xl font-semibold text-brand">{t('projects.description')}</h2>
              <p className="wrap-anywhere whitespace-pre-wrap">{project.description || t('projects.noDescription')}</p>
            </section>
            <section className="grid gap-3 rounded-card bg-surface p-5 shadow-card md:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="font-display text-2xl font-semibold text-brand">{t('projects.members')}</h2>
                <span className="text-sm">{t('projects.places', { count: project.memberCount })}</span>
              </div>
              {project.members.length ? (
                <ul className="divide-y divide-line">
                  {project.members.map((member) => (
                    <li key={member.employeeId} className="flex min-h-11 items-center justify-between gap-4 py-1">
                      <span className="wrap-anywhere font-medium">{member.firstName} {member.lastName}</span>
                      <span className="shrink-0">{percent.format(member.allocation / 100)}</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted">{t('projects.emptyRoster')}</p>}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
