'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/layout/icon';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui/button';
import { RatingBar } from '@/components/ui/rating-bar';
import type { EmployeeSearchResult } from '@/types/api';

/** The people in the order the service gave: best score first */
interface ResultListProps {
  results: EmployeeSearchResult[];
  team: EmployeeSearchResult[];
  onToggle: (employee: EmployeeSearchResult) => void;
}

function ResultList({ results, team, onToggle }: ResultListProps) {
  const { t } = useTranslation();

  return (
    <ol className="overflow-hidden rounded-card bg-surface shadow-card">
      {results.map((employee, index) => {
        const inTeam = team.some((member) => member.id === employee.id);
        const name = `${employee.firstName} ${employee.lastName}`;
        return (
          <li
            key={employee.id}
            className={cn(
              'grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-2 border-l-4 border-t border-t-line px-4 py-3 first:border-t-0',
              'md:grid-cols-[auto_minmax(10rem,1fr)_minmax(11rem,1.5fr)_auto] md:items-center',
              inTeam ? 'border-l-brand bg-tint' : 'border-l-transparent'
            )}
          >
            <span className="grid size-8 place-items-center rounded-full bg-brand text-sm font-semibold text-brand-text">
              {index + 1}
            </span>
            <div className="col-span-2 min-w-0 md:col-span-1">
              <h3 className="font-sans font-semibold">
                {/* A new tab: the search and the team live only in this one */}
                <Link href={`/profile/${employee.id}`} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-action underline underline-offset-4">
                  {name}
                  <Icon name="external" className="h-3.5 w-3.5" />
                  {' '}
                  <span className="sr-only">{t('opensInNewTab')}</span>
                </Link>
              </h3>
              <p className="text-xs text-muted font-sans">{employee.email}</p>
            </div>
            <Button
              variant={inTeam ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => onToggle(employee)}
              aria-label={t(inTeam ? 'removeFromTeamNamed' : 'addToTeamNamed', { name })}
              className="col-start-3 row-start-2 self-end md:col-start-auto md:row-start-auto md:self-center md:order-last"
            >
              {t(inTeam ? 'removeFromTeam' : 'addToTeam')}
            </Button>
            <ul aria-label={t('skills')} className="col-start-2 row-start-2 flex min-w-0 flex-col gap-1.5 md:col-start-auto md:row-start-auto">
              {employee.skills.map((skill) => (
                <li key={skill.skillId} className="flex flex-wrap items-center gap-x-2 text-sm font-sans">
                  <span className="min-w-[4.5rem] font-medium text-foreground">{skill.skillName}</span>
                  <RatingBar rating={skill.rating} />
                  <span className="text-xs text-muted">{t(`rating${skill.rating}`, { defaultValue: String(skill.rating) })}</span>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}

export { ResultList };
