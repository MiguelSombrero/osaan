'use client';

import { useTranslation } from 'react-i18next';
import type { ProjectResponse } from '@/api/generated/projects/projects.schemas';
import { AllocationVine } from './art';
import { HomeLink, HomeSection, LoadFailed } from './section';

/** A manager's projects, with each member's allocation drawn as a vine */
function Projects({ projects, error, onRetry }: { projects: ProjectResponse[]; error?: string; onRetry: () => void }) {
  const { t, i18n } = useTranslation();

  return (
    <HomeSection title={t('projects.own')} link={{ href: '/projects', label: t('allProjects') }} className="bg-tint">
      {error && <LoadFailed message={error} onRetry={onRetry} />}
      <div className="grid gap-12">
        {projects
          .toSorted((a, b) => a.name.localeCompare(b.name, i18n.language))
          .map((project) => (
            <div key={project.id}>
              <h3 className="mb-4 break-words font-display text-2xl">
                <HomeLink href={`/projects/${project.id}`}>{project.name}</HomeLink>
              </h3>
              {project.members.length === 0 && <p className="text-muted">{t('projects.noMembers')}</p>}
              <ul className="grid gap-6">
                {project.members.map((member) => {
                  const name = `${member.firstName} ${member.lastName}`;
                  return (
                    <li
                      key={member.employeeId}
                      aria-label={`${name}, ${t('allocationOf', { value: member.allocation })}`}
                      className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 md:grid-cols-[13rem_1fr_6rem]"
                    >
                      <span className="min-w-0 break-words font-display text-xl font-semibold text-brand">{name}</span>
                      <AllocationVine allocation={member.allocation} className="order-last col-span-2 w-full md:order-none md:col-span-1" />
                      <span className="whitespace-nowrap text-right font-display text-2xl font-semibold text-brand">
                        {member.allocation} %
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
      </div>
    </HomeSection>
  );
}

export { Projects };
