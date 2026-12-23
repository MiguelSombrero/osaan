'use client';

import { useCallback, useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '@/api/fetcher';
import type { BffTeamRefusalProblem, DemandResponse, TeamResponse } from '@/api/generated/projects/projects.schemas';
import { Button, Modal } from '@/components/ui';
import { apiErrorMessage } from '@/lib/api-error-message';
import { allocations } from './allocation-editor';
import { FreeShare, PersonSkills } from './demand-teams';
import { meets, NarrowDemandQuestion } from './narrow-demand';
import { projectProblem } from './project-problem';

type Refusal = NonNullable<BffTeamRefusalProblem['refusals']>[number];

const capacityExceeded = 'urn:osaan:problem:allocation-capacity-exceeded';
const failureMessages: Record<string, string> = {
  'urn:osaan:problem:project-full': 'projects.full',
  'urn:osaan:problem:employee-unknown': 'projects.unknownEmployee',
};

export function TakeTeamDialog({ team, number, placesLeft, narrowing, onAdd, onClose, onRemoveDemand }: {
  team: TeamResponse;
  number: number;
  placesLeft: number;
  /** Set for one person taken from a larger team: the question is then about narrowing the demand */
  narrowing?: { demand: DemandResponse; onNarrow: () => Promise<void> };
  onAdd: (members: { employeeId: string; allocation: number }[]) => Promise<void>;
  /** `added` says whether the team went in before the dialog closed, `narrowed` whether the demand was narrowed */
  onClose: (added: boolean, narrowed?: boolean) => void;
  onRemoveDemand: () => void;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const [values, setValues] = useState<Record<string, number>>({});
  const [refused, setRefused] = useState<Record<string, Refusal>>({});
  const [free, setFree] = useState<Record<string, number>>({});
  const [tried, setTried] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const [added, setAdded] = useState(false);
  const [narrowFailure, setNarrowFailure] = useState<unknown>();
  const submitting = useRef(false);
  const fields = useRef<Record<string, HTMLSelectElement | null>>({});
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' });
  const format = (amount: number) => percent.format(amount / 100);
  const alone = team.people.length === 1;
  const missing = team.people.find((person) => values[person.employeeId] === undefined);
  const fits = team.people.length <= placesLeft;
  const refusals = team.people.filter((person) => refused[person.employeeId]);
  const nameOf = (person: TeamResponse['people'][number]) => `${person.firstName} ${person.lastName}`;
  const focusFirst = useCallback(() => Object.values(fields.current)[0]?.focus(), []);
  const focusQuestion = useCallback((text: HTMLParagraphElement | null) => text?.focus(), []);
  const problem = projectProblem(failure);
  const error = !failure || refusals.length ? ''
    : problem && failureMessages[problem] ? t(failureMessages[problem]) : apiErrorMessage(failure, t);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !fits) return;
    if (missing) {
      setTried(true);
      fields.current[missing.employeeId]?.focus();
      return;
    }
    submitting.current = true;
    setSaving(true);
    setFailure(undefined);
    setRefused({});
    try {
      await onAdd(team.people.map(({ employeeId }) => ({ employeeId, allocation: values[employeeId] })));
      setAdded(true);
    } catch (error) {
      setFailure(error);
      const list = error instanceof ApiError ? (error.data as BffTeamRefusalProblem | undefined)?.refusals ?? [] : [];
      setRefused(Object.fromEntries(list.map((refusal) => [refusal.employeeId, refusal])));
      setFree((known) => ({ ...known, ...Object.fromEntries(list.map((refusal) => [refusal.employeeId, refusal.free])) }));
      if (list.length) fields.current[list[0].employeeId]?.focus();
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  async function narrow() {
    if (submitting.current || !narrowing) return;
    submitting.current = true;
    setSaving(true);
    setNarrowFailure(undefined);
    try {
      await narrowing.onNarrow();
      onClose(true, true);
    } catch (error) {
      setNarrowFailure(error);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  // Nothing left to narrow to, as the page sees it or as the service found: removing is what is left to suggest
  const narrows = !!narrowing && projectProblem(narrowFailure) !== 'urn:osaan:problem:demand-all-met'
    && !narrowing.demand.competences.every((competence) => meets(team.people[0], competence));
  const title = added ? t(narrows ? 'demand.askNarrow' : 'demand.askRemove')
    : alone ? t('demand.takePersonTitle', { name: nameOf(team.people[0]) }) : t('demand.takeTitle', { number });

  return (
    <Modal open onClose={() => onClose(added)} onOpen={focusFirst} dismissible={!saving} title={title}
      className="max-h-[92dvh] max-w-xl overflow-y-auto max-md:mb-0 max-md:w-full max-md:max-w-full max-md:rounded-b-none"
      bodyClassName="grid gap-4 wrap-anywhere">
      {added && narrows ? (
        <NarrowDemandQuestion person={team.people[0]} demand={narrowing.demand} saving={saving} failure={narrowFailure}
          onNarrow={() => void narrow()} onKeep={() => onClose(true)} />
      ) : added ? (
        <>
          {/* Focused, not the button: a second Enter must not remove the demand */}
          <p ref={focusQuestion} tabIndex={-1} className="text-sm">
            {t('demand.added', { count: team.people.length })} {t('demand.askRemoveWhy')}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" onClick={onRemoveDemand}>{t('demand.remove')}</Button>
            <Button type="button" variant="secondary" onClick={() => onClose(true)}>{t('demand.keep')}</Button>
          </div>
        </>
      ) : (
        <form className="grid gap-4" noValidate onSubmit={(event) => void submit(event)}>
          <div role="alert" className="empty:sr-only">
            {!!refusals.length && (
              <div className="rounded-field bg-error-soft p-3 text-sm">
                <p className="font-semibold text-error">{t('demand.teamRefused')}</p>
                <ul>
                  {refusals.map((person) => {
                    const refusal = refused[person.employeeId];
                    return (
                      <li key={person.employeeId}>
                        <b>{nameOf(person)}:</b>{' '}
                        {refusal.problem === capacityExceeded
                          ? t('demand.freeNow', { free: format(refusal.free), chosen: format(values[person.employeeId]) })
                          : t('projects.alreadyMember')}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {error && <p className="text-sm text-error">{error}</p>}
          </div>
          <ul className="divide-y divide-line">
            {team.people.map((person) => {
              const employee = person.employeeId;
              const share = free[employee] ?? person.free;
              const value = values[employee];
              const absent = tried && value === undefined;
              return (
                <li key={employee} className="grid gap-2 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold">{nameOf(person)}</p>
                    <FreeShare free={share} />
                  </div>
                  <PersonSkills competences={person.competences} />
                  <div className="grid gap-1">
                    <label htmlFor={`${id}-${employee}`} className="text-sm font-medium">
                      {t('projects.allocation')}<span className="sr-only">, {nameOf(person)}</span>
                    </label>
                    <select id={`${id}-${employee}`} ref={(field) => { fields.current[employee] = field; }}
                      className="min-h-11 w-full max-w-48 rounded-field border border-control bg-surface px-3 py-2 aria-invalid:border-2 aria-invalid:border-error"
                      value={value ?? ''} disabled={saving} aria-invalid={absent || undefined}
                      aria-describedby={absent ? `${id}-${employee}-error` : undefined}
                      onChange={(event) => {
                        setValues((known) => ({ ...known, [employee]: Number(event.target.value) }));
                        setRefused((known) => Object.fromEntries(Object.entries(known).filter(([key]) => key !== employee)));
                        setFailure(undefined);
                      }}>
                      <option value="" disabled>{t('demand.choose')}</option>
                      {allocations.map((allocation) => (
                        <option key={allocation} value={allocation} disabled={allocation > share}>{format(allocation)}</option>
                      ))}
                    </select>
                    {absent && <p id={`${id}-${employee}-error`} className="text-sm text-error">{t('demand.missingAllocation')}</p>}
                  </div>
                </li>
              );
            })}
          </ul>
          <p role="alert" className="text-sm text-error empty:sr-only">
            {tried && missing ? t('demand.missingAllocations') : !fits && !saving ? t('demand.doesNotFit', { count: placesLeft }) : ''}
          </p>
          <p role="status" className="sr-only">{saving ? t('demand.adding') : ''}</p>
          <div className="flex flex-wrap gap-2">
            {/* Not `disabled` while one is missing: pressing it says which */}
            <Button type="submit" className="h-auto min-h-11 py-2 aria-disabled:bg-disabled aria-disabled:text-disabled-text"
              loading={saving} aria-disabled={!!missing || !fits || undefined}>
              {t('demand.addPeople', { count: team.people.length })}
            </Button>
            <Button type="button" variant="secondary" className="h-auto min-h-11 py-2" disabled={saving}
              onClick={() => onClose(false)}>{t('cancel')}</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
