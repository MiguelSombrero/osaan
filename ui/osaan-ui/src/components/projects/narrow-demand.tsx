'use client';

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DemandResponse, TeamResponse } from '@/api/generated/projects/projects.schemas';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import { projectProblem } from './project-problem';

type Person = TeamResponse['people'][number];

const failures: Record<string, string> = {
  'urn:osaan:problem:demand-nothing-met': 'demand.narrowNothing',
  'urn:osaan:problem:demand-changed': 'demand.narrowChanged',
};

export const meets = (person: Person, competence: DemandResponse['competences'][number]) =>
  person.competences.some((own) => own.skillId === competence.skillId && own.rating >= competence.minimumRating);

/** The second step after one person of a team went in: the service decides what is left, this shows it first. */
export function NarrowDemandQuestion({ person, demand, saving, failure, onNarrow, onKeep }: {
  person: Person;
  demand: DemandResponse;
  saving: boolean;
  failure: unknown;
  onNarrow: () => void;
  onKeep: () => void;
}) {
  const { t } = useTranslation();
  // Kept while saving: a narrowing that goes through changes the demand just before the dialog closes. A demand
  // read again after a refusal is what a retry would narrow, so the question moves on to it
  const [asked, setAsked] = useState(demand);
  if (!saving && asked.id !== demand.id) setAsked(demand);
  const focus = useCallback((text: HTMLParagraphElement | null) => text?.focus(), []);
  const name = person.firstName;
  const left = asked.competences.filter((competence) => !meets(person, competence)).length;
  const people = Math.max(1, Math.min(asked.people - 1, left));
  const problem = projectProblem(failure);

  return (
    <>
      {/* Focused, not the button: a second Enter must not narrow the demand */}
      <p ref={focus} tabIndex={-1} className="text-sm">{t('demand.narrowWhy', { name: `${name} ${person.lastName}` })}</p>
      <div className="grid gap-2 rounded-field bg-tint p-3 text-sm">
        <ul className="grid gap-1">
          {asked.competences.map((competence) => {
            const met = meets(person, competence);
            return (
              <li key={competence.skillId} className="flex flex-wrap gap-x-2">
                <span className={cn('min-w-[4.5rem] font-medium', met && 'text-muted line-through')}>{competence.skillName}</span>
                <span className={cn(met && 'text-muted')}>{met ? t('demand.met', { name }) : t('demand.stays')}</span>
              </li>
            );
          })}
        </ul>
        <p>{t('demand.peopleChange', { from: asked.people, to: people })}</p>
      </div>
      <p role="alert" className="text-sm text-error empty:sr-only">
        {!failure ? '' : problem && failures[problem] ? t(failures[problem], { name })
          : t('demand.narrowFailed', { name })}
      </p>
      <p role="status" className="sr-only">{saving ? t('demand.saving') : ''}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="button" loading={saving} onClick={onNarrow}>{t(failure ? 'retryAction' : 'demand.narrow')}</Button>
        <Button type="button" variant="secondary" disabled={saving} onClick={onKeep}>{t('demand.keepAsIs')}</Button>
      </div>
    </>
  );
}
