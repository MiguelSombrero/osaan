'use client';

import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { DemandRequest, DemandResponse, TeamResponse } from '@/api/generated/projects/projects.schemas';
import { getProjectResponseMemberCountMax } from '@/api/generated/zod/projects';
import { ConditionList, type Condition } from '@/components/manager/condition-list';
import { Button, ErrorState, Notice } from '@/components/ui';
import { useProjectDemand } from '@/hooks/use-project-demand';
import { useProjectStaffing } from '@/hooks/use-project-staffing';
import { useTransient } from '@/hooks/use-transient';
import { apiErrorMessage } from '@/lib/api-error-message';
import type { Rating } from '@/types/rating';
import { DemandTeams } from './demand-teams';
import { projectProblem } from './project-problem';
import { TakeTeamDialog } from './take-team-dialog';

interface Draft {
  conditions: Condition[];
  people: number;
}

const draftOf = (demand: DemandResponse | null): Draft => ({
  conditions: (demand?.competences ?? []).map((c) => ({
    skillId: c.skillId, skillName: c.skillName, minRating: c.minimumRating as Rating,
  })),
  people: demand?.people ?? 1,
});

const termsOf = ({ conditions, people }: Draft): DemandRequest => ({
  people,
  competences: conditions.map((c) => ({ skillId: c.skillId, minimumRating: c.minRating })),
});

/** The same terms give the same text, in whatever order the skills were chosen */
const asText = ({ conditions, people }: Draft) =>
  `${people}|${conditions.map((c) => `${c.skillId}:${c.minRating}`).sort().join()}`;

const problems: Record<string, string> = {
  'urn:osaan:problem:demand-competence-count': 'demand.competenceCount',
  'urn:osaan:problem:demand-skill-repeated': 'demand.skillRepeated',
  'urn:osaan:problem:demand-rating-invalid': 'demand.ratingInvalid',
  'urn:osaan:problem:demand-people-invalid': 'demand.peopleInvalid',
  'urn:osaan:problem:demand-too-many-people': 'demand.tooManyPeople',
  'urn:osaan:problem:demand-skill-unknown': 'demand.skillUnknown',
};

const card = 'grid gap-3 rounded-card bg-surface p-5 shadow-card md:p-6';
const heading = 'font-display text-2xl font-semibold text-brand';

export function ProjectDemand({ projectId, memberCount }: { projectId: string; memberCount: number }) {
  const { t } = useTranslation();
  const { query, save, narrow, remove } = useProjectDemand(projectId);
  const [edited, setEdited] = useState<Draft>();
  const [status, setStatus] = useState('');
  const [notice, showNotice] = useTransient<string>();
  const [error, setError] = useState<unknown>();
  const [taking, setTaking] = useState<{ team: TeamResponse; number: number; from?: DemandResponse }>();
  const staffing = useProjectStaffing(projectId);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const teamsRef = useRef<HTMLHeadingElement>(null);
  const demandHeading = useId();
  const teamsHeading = useId();

  const demand = query.data?.demand ?? null;
  const draft = edited ?? draftOf(demand);
  const dirty = !!demand && asText(draft) !== asText(draftOf(demand));
  const unsaved = draft.conditions.length > 0 && (!demand || dirty);
  const busy = save.isPending || remove.isPending;

  const revision = useRef(0);

  function change(conditions: Condition[], people = draft.people) {
    revision.current++;
    setEdited({ conditions, people: Math.min(people, Math.max(1, conditions.length)) });
    setStatus('');
    setError(undefined);
  }

  async function store(terms: Draft) {
    if (busy) return;
    setError(undefined);
    const submitted = revision.current;
    setStatus(t('demand.saving'));
    try {
      await save.mutateAsync({ projectId, data: termsOf(terms) });
      setStatus('');
      if (revision.current === submitted) showNotice(t('demand.saved'), 3000);
    } catch (error) {
      setStatus('');
      setError(error);
    }
  }

  async function removeDemand() {
    if (busy || !demand) return;
    setError(undefined);
    try {
      await remove.mutateAsync({ projectId });
      setEdited(undefined);
      setStatus(t('demand.removed'));
      headingRef.current?.focus();
    } catch (error) {
      setError(error);
    }
  }

  const placesLeft = getProjectResponseMemberCountMax - memberCount;

  // The team's card may be gone by now, and with it the button that opened the dialog
  function finishTaking(added: boolean, narrowed = false) {
    if (added && taking) {
      // The draft in the card was of the demand that the narrowing replaced
      if (narrowed) setEdited(undefined);
      showNotice(narrowed ? t('demand.narrowed') : t('demand.added', { count: taking.team.people.length }), 3000);
      requestAnimationFrame(() => teamsRef.current?.focus());
    }
    setTaking(undefined);
  }

  if (query.isPending) return <p role="status" className="text-sm text-muted">{t('loading')}</p>;
  if (!query.data) {
    return <ErrorState title={t('demand.loadError')} message={apiErrorMessage(query.error, t)} onRetry={() => void query.refetch()} />;
  }

  const problem = projectProblem(error);
  const most = Math.max(1, draft.conditions.length);
  const step = (by: number) => {
    const next = draft.people + by;
    if (next >= 1 && next <= most) change(draft.conditions, next);
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:grid-cols-[21rem_minmax(0,1fr)] md:gap-6">
      {/* Always there, so that a screen reader announces what appears in it */}
      <div role="status" className="pointer-events-none fixed inset-x-0 top-3 z-40 flex justify-center px-4">
        {notice && <Notice>{notice}</Notice>}
      </div>

      <section aria-labelledby={demandHeading} className={card}>
        <h2 id={demandHeading} ref={headingRef} tabIndex={-1} className={heading}>{t('demand.title')}</h2>
        {!draft.conditions.length && <p className="text-sm text-muted">{t('demand.intro')}</p>}
        <ConditionList label={t('skills')} conditions={draft.conditions} onChange={(conditions) => change(conditions)} />
        <People people={draft.people} most={most} onStep={step} />
        <div className="flex flex-wrap gap-2">
          {/* Not `disabled`: a disabled button drops the focus */}
          <Button type="button" aria-disabled={!unsaved || busy || undefined} className="aria-disabled:bg-disabled aria-disabled:text-disabled-text"
            onClick={() => { if (unsaved) void store(draft); }}>
            {t(demand ? 'demand.saveChanges' : 'demand.save')}
          </Button>
          {dirty && (
            <Button type="button" variant="secondary" onClick={() => {
              revision.current++;
              setEdited(undefined);
              setError(undefined);
              headingRef.current?.focus();
            }}>{t('demand.revert')}</Button>
          )}
          {demand && <Button type="button" variant="ghost" onClick={() => void removeDemand()}>{t('demand.remove')}</Button>}
        </div>
        <p role="alert" className="text-sm text-error empty:sr-only">
          {error ? (problem && problems[problem] ? t(problems[problem]) : apiErrorMessage(error, t)) : ''}
        </p>
        {/* A removal is for screen readers only: the emptied card shows it to everyone else */}
        <p role="status" className={status === t('demand.removed') ? 'sr-only' : 'text-sm empty:sr-only'}>{status}</p>
      </section>

      <section aria-labelledby={teamsHeading} className="grid min-w-0 gap-3">
        <h2 id={teamsHeading} ref={teamsRef} tabIndex={-1} className={heading}>{t('demand.matches')}</h2>
        {dirty && <p className="rounded-field bg-tint p-3 text-sm">{t('demand.showingSaved')}</p>}
        <DemandTeams projectId={projectId} demand={demand} placesLeft={placesLeft}
          onTake={(team, number) => setTaking({ team, number })}
          onTakeOne={(team, number, person) => setTaking({ team: { ...team, people: [person] }, number, from: demand ?? undefined })} />
      </section>
      {/* Here and not in the team's card: the card leaves the list when its people are members */}
      {taking && (
        <TakeTeamDialog team={taking.team} number={taking.number} placesLeft={placesLeft}
          narrowing={taking.from && {
            demand: demand ?? taking.from,
            onNarrow: async () => {
              try {
                await narrow.mutateAsync({ projectId, data: { employeeId: taking.team.people[0].employeeId } });
              } catch (error) {
                // A demand that changed or went meanwhile is read again, so the question is about what there is
                void query.refetch();
                throw error;
              }
            },
          }}
          onClose={finishTaking}
          onRemoveDemand={() => { finishTaking(true); void removeDemand(); }}
          onAdd={async (members) => {
            try {
              await staffing.addTeam.mutateAsync({ projectId, data: { members } });
            } catch (error) {
              // What refused it may have changed the list and the numbers shown with it
              void staffing.refresh();
              throw error;
            }
          }} />
      )}
    </div>
  );
}

function People({ people, most, onStep }: { people: number; most: number; onStep: (by: number) => void }) {
  const { t } = useTranslation();
  const labelId = useId();
  const hintId = useId();
  const stepButton = 'size-11 px-0 text-lg aria-disabled:border-transparent aria-disabled:bg-disabled aria-disabled:text-disabled-text';
  return (
    <div>
      <p id={labelId} className="mb-2 text-sm text-muted">{t('demand.people')}</p>
      <div role="group" aria-labelledby={labelId} aria-describedby={hintId} className="flex items-center gap-2">
        <Button type="button" variant="secondary" className={stepButton} aria-label={t('demand.fewerPeople')}
          aria-disabled={people <= 1 || undefined} onClick={() => onStep(-1)}>−</Button>
        <output className="min-w-8 text-center font-medium">{people}</output>
        <Button type="button" variant="secondary" className={stepButton} aria-label={t('demand.morePeopleButton')}
          aria-disabled={people >= most || undefined} onClick={() => onStep(1)}>+</Button>
      </div>
      <p id={hintId} className="mt-2 mb-2 text-xs text-muted">{t('demand.peopleHint')}</p>
    </div>
  );
}
