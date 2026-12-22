'use client';

import { useTranslation } from 'react-i18next';
import type { TeamResponse, TeamsResponse } from '@/api/generated/projects/projects.schemas';
import { Button, Spinner } from '@/components/ui';
import { RatingBar } from '@/components/ui/rating-bar';
import { useDemandTeams } from '@/hooks/use-project-demand';
import { cn } from '@/lib/cn';

/** Below this share of free time a person shows as booked, as the service orders them */
const BOOKED_BELOW = 10;

export function DemandTeams({ projectId, demandId, people, placesLeft }: {
  projectId: string;
  demandId: string;
  people: number;
  placesLeft: number;
}) {
  const { t } = useTranslation();
  const teams = useDemandTeams(projectId, demandId);

  if (teams.data) return <Teams result={teams.data} people={people} placesLeft={placesLeft} />;
  if (teams.isError) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 rounded-card bg-surface p-5 shadow-card">
        <p className="text-sm text-error">{t('demand.teamsError')}</p>
        <Button variant="secondary" size="sm" onClick={() => void teams.refetch()}>{t('retryAction')}</Button>
      </div>
    );
  }
  return (
    <div className="grid justify-items-center gap-2 rounded-card bg-surface p-8 shadow-card">
      <Spinner />
      <p className="text-sm text-muted">{t('demand.finding')}</p>
    </div>
  );
}

function Teams({ result, people, placesLeft }: { result: TeamsResponse; people: number; placesLeft: number }) {
  const { t } = useTranslation();
  const { teams, more, unmetCompetences } = result;

  if (!teams.length) {
    const unmet = unmetCompetences
      .map((competence) => t('demand.atLeast', { skill: competence.skillName, rating: competence.minimumRating }))
      .join(', ');
    return (
      <div role="status" className="rounded-card bg-tint p-4 text-sm">
        <p className="font-semibold">{t('demand.noTeams')}</p>
        <p>{unmet ? t('demand.unmet', { competences: unmet }) : t('demand.morePeople', { count: people })}</p>
      </div>
    );
  }

  return (
    <>
      <p role="status" className="text-sm text-muted">
        {more ? t('demand.firstTeams', { count: teams.length }) : t('demand.teamCount', { count: teams.length })}
      </p>
      <ol className="grid gap-3">
        {teams.map((team, index) => (
          <Team key={team.people.map((person) => person.employeeId).join()} team={team} number={index + 1}
            placesLeft={placesLeft} />
        ))}
      </ol>
    </>
  );
}

function Team({ team, number, placesLeft }: { team: TeamResponse; number: number; placesLeft: number }) {
  const { t, i18n } = useTranslation();
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' });
  const alone = team.people.length === 1;
  const fits = team.people.length <= placesLeft;

  return (
    <li className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className={cn('flex flex-wrap items-center justify-between gap-2 px-4 py-3', fits ? 'bg-tint' : 'bg-error-soft')}>
        <h3 className="font-display text-lg font-semibold text-brand">
          {alone
            ? `${team.people[0].firstName} ${team.people[0].lastName}`
            : t('demand.team', { number, count: team.people.length })}
        </h3>
        {!fits && <p className="text-sm font-medium text-error">{t('demand.doesNotFit', { count: placesLeft })}</p>}
      </div>
      <ul className="divide-y divide-line">
        {team.people.map((person) => (
          <li key={person.employeeId} className="grid gap-x-3 gap-y-2 px-4 py-3 md:grid-cols-[14rem_minmax(0,1fr)] md:items-center">
            <div className="min-w-0">
              {!alone && <p className="font-semibold">{person.firstName} {person.lastName}</p>}
              <p className={cn('w-fit rounded-full px-3 text-xs font-medium',
                person.free < BOOKED_BELOW ? 'bg-error-soft text-error' : 'bg-brand-soft text-brand')}>
                {t('demand.free', { share: percent.format(person.free / 100) })}
              </p>
            </div>
            <ul aria-label={t('skills')} className="flex min-w-0 flex-col gap-1.5">
              {person.competences.map((competence) => (
                <li key={competence.skillId} className="flex flex-wrap items-center gap-x-2 text-sm">
                  <span className="min-w-[4.5rem] font-medium">{competence.skillName}</span>
                  <RatingBar rating={competence.rating} />
                  <span aria-hidden="true" className="text-xs text-muted">{t(`rating${competence.rating}`)}</span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </li>
  );
}
