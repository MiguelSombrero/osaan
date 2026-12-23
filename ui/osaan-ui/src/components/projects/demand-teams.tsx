'use client';

import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import type { TeamResponse, TeamsResponse } from '@/api/generated/projects/projects.schemas';
import { Button, Spinner } from '@/components/ui';
import { RatingBar } from '@/components/ui/rating-bar';
import { useDemandTeams } from '@/hooks/use-project-demand';
import { cn } from '@/lib/cn';

/** Below this share of free time a person shows as booked, as the service orders them */
const BOOKED_BELOW = 10;

export function DemandTeams({ projectId, demand, placesLeft, onTake, onTakeOne }: {
  projectId: string;
  /** The saved demand, or nothing: the status region is there before there is anything to announce */
  demand: { id: string; people: number } | null;
  placesLeft: number;
  onTake: (team: TeamResponse, number: number) => void;
  onTakeOne: (team: TeamResponse, number: number, person: TeamResponse['people'][number]) => void;
}) {
  const { t } = useTranslation();
  const query = useDemandTeams(projectId, demand?.id);
  const result = demand ? query.data : undefined;
  const loading = !!demand && !result && !query.isError;
  const none = result && !result.teams.length;

  return (
    <>
      <div role="status" className={cn(
        !demand || query.isError ? 'sr-only' : 'text-sm',
        none && 'rounded-card bg-tint p-4',
        loading && 'grid justify-items-center gap-2 rounded-card bg-surface p-8 text-muted shadow-card',
        !none && !loading && 'text-muted',
      )}>
        {loading && (
          <>
            <span aria-hidden="true"><Spinner /></span>
            <p>{t('demand.finding')}</p>
          </>
        )}
        {none && <NoTeams result={result} people={demand!.people} />}
        {result && !none && (
          <p>{t(result.more ? 'demand.firstTeams' : 'demand.teamCount', { count: result.teams.length })}</p>
        )}
      </div>
      {!demand && <p className="rounded-card bg-surface p-5 text-center text-sm shadow-card">{t('demand.saveFirst')}</p>}
      {demand && !result && query.isError && (
        <div role="alert" className="grid justify-items-start gap-2 rounded-card bg-surface p-5 shadow-card">
          <p className="text-sm text-error">{t('demand.teamsError')}</p>
          <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>{t('retryAction')}</Button>
        </div>
      )}
      {!!result?.teams.length && (
        <ol className="grid gap-3">
          {result.teams.map((team, index) => (
            <Team key={team.people.map((person) => person.employeeId).join()} team={team} number={index + 1}
              placesLeft={placesLeft} onTake={onTake} onTakeOne={onTakeOne} />
          ))}
        </ol>
      )}
    </>
  );
}

function NoTeams({ result, people }: { result: TeamsResponse; people: number }) {
  const { t } = useTranslation();
  const unmet = result.unmetCompetences
    .map((competence) => t('demand.atLeast', { skill: competence.skillName, rating: competence.minimumRating }))
    .join(', ');
  return (
    <>
      <p className="font-semibold">{t('demand.noTeams')}</p>
      <p>{unmet ? t('demand.unmet', { competences: unmet }) : t('demand.morePeople', { count: people })}</p>
    </>
  );
}

export function FreeShare({ free }: { free: number }) {
  const { t, i18n } = useTranslation();
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' });
  return (
    <p className={cn('w-fit rounded-full px-3 text-xs font-medium',
      free < BOOKED_BELOW ? 'bg-error-soft text-error' : 'bg-brand-soft text-brand')}>
      {t('demand.free', { share: percent.format(free / 100) })}
    </p>
  );
}

export function PersonSkills({ competences }: { competences: TeamResponse['people'][number]['competences'] }) {
  const { t } = useTranslation();
  return (
    <ul aria-label={t('skills')} className="flex min-w-0 flex-col gap-1.5">
      {competences.map((competence) => (
        <li key={competence.skillId} className="flex flex-wrap items-center gap-x-2 text-sm">
          <span className="min-w-[4.5rem] font-medium">{competence.skillName}</span>
          <RatingBar rating={competence.rating} />
          <span aria-hidden="true" className="text-xs text-muted">{t(`rating${competence.rating}`)}</span>
        </li>
      ))}
    </ul>
  );
}

function Team({ team, number, placesLeft, onTake, onTakeOne }: {
  team: TeamResponse;
  number: number;
  placesLeft: number;
  onTake: (team: TeamResponse, number: number) => void;
  onTakeOne: (team: TeamResponse, number: number, person: TeamResponse['people'][number]) => void;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const alone = team.people.length === 1;
  const fits = team.people.length <= placesLeft;

  return (
    <li className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className={cn('flex flex-wrap items-center justify-between gap-2 px-4 py-3', fits ? 'bg-tint' : 'bg-error-soft')}>
        <h3 id={headingId} className="font-display text-lg font-semibold text-brand">
          {alone
            ? `${team.people[0].firstName} ${team.people[0].lastName}`
            : t('demand.team', { number, count: team.people.length })}
        </h3>
        {fits ? (
          <Button type="button" variant="secondary" aria-describedby={headingId} onClick={() => onTake(team, number)}>
            {t(alone ? 'demand.takePerson' : 'demand.takeTeam')}
          </Button>
        ) : <p className="text-sm font-medium text-error">{t('demand.doesNotFit', { count: placesLeft })}</p>}
      </div>
      <ul className="divide-y divide-line">
        {team.people.map((person) => (
          <li key={person.employeeId} className={cn('grid gap-x-3 gap-y-2 px-4 py-3 md:items-center',
            alone ? 'md:grid-cols-[14rem_minmax(0,1fr)]' : 'md:grid-cols-[14rem_minmax(0,1fr)_auto]')}>
            <div className="min-w-0">
              {!alone && <p className="font-semibold">{person.firstName} {person.lastName}</p>}
              <FreeShare free={person.free} />
            </div>
            <PersonSkills competences={person.competences} />
            {!alone && placesLeft > 0 && (
              <Button type="button" variant="secondary" size="sm" className="justify-self-start"
                onClick={() => onTakeOne(team, number, person)}>
                {t('demand.takePerson')}<span className="sr-only">, {person.firstName} {person.lastName}</span>
              </Button>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}
