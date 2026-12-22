'use client';

import { useCallback, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { MemberResponse } from '@/api/generated/projects/projects.schemas';
import { findEmployeesByNameQueryNameMax } from '@/api/generated/zod/employees';
import { getEmployeeCompetencesQueryEmployeeIdsMax } from '@/api/generated/zod/competences';
import { Button, Modal } from '@/components/ui';
import { useProjectAvailability, useProjectCandidates, useProjectSkills, type ProjectCandidate } from '@/hooks/use-project-staffing';
import { apiErrorMessage } from '@/lib/api-error-message';
import { AllocationEditor } from './allocation-editor';
import { ProjectSkillList } from './project-skills';

export function AddProjectMemberDialog({ members, onClose, onAdd, saving, full, onStaleProject }: {
  members: MemberResponse[];
  onClose: () => void;
  onAdd: (person: ProjectCandidate, allocation: number) => Promise<void>;
  saving: boolean;
  full: boolean;
  onStaleProject: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const focusName = useCallback(() => inputRef.current?.focus(), []);
  const focusSelection = useCallback((heading: HTMLHeadingElement | null) => heading?.focus(), []);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<ProjectCandidate>();
  const search = useProjectCandidates(selected ? '' : name);
  const candidates = (search.data ?? []).filter((person) => !members.some((member) => member.employeeId === person.id));
  const ids = candidates.map(({ id }) => id);
  const skills = useProjectSkills(ids);
  const availability = useProjectAvailability(ids);
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' });
  const searching = !!name.trim() && (search.waiting || search.isPending);
  const status = !name.trim() ? t('projects.searchPrompt') : searching ? t('loading')
    : search.isError ? apiErrorMessage(search.error, t)
      : t('projects.searchCount', { count: candidates.length });

  return (
    <Modal open onClose={onClose} onOpen={focusName} dismissible={!saving} title={t('projects.addMember')}
      className="w-[calc(100%-2rem)] max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
      bodyClassName="grid gap-4 wrap-anywhere">
      {selected ? (
        <div className="grid gap-3">
          <h3 ref={focusSelection} tabIndex={-1} className="font-display text-lg font-semibold text-brand">
            {selected.firstName} {selected.lastName}
          </h3>
          <AllocationEditor employeeId={selected.id} onSave={(allocation) => onAdd(selected, allocation)}
            disabled={full || members.some((member) => member.employeeId === selected.id)} onStaleProject={onStaleProject}
            onCancel={() => { setSelected(undefined); requestAnimationFrame(focusName); }} />
        </div>
      ) : (
        <>
          <div className="grid gap-1">
            <label htmlFor={id} className="font-medium">{t('projects.employeeName')}</label>
            <input id={id} ref={inputRef} type="search" value={name} maxLength={findEmployeesByNameQueryNameMax}
              className="min-h-11 w-full rounded-field border border-control bg-surface px-3 py-2"
              onChange={(event) => setName(event.target.value)} />
          </div>
          <p role="status" className="text-sm text-muted">{status}</p>
          {search.isError && name.trim() && !search.waiting && (
            <div><Button variant="secondary" onClick={() => void search.refetch()}>{t('retryAction')}</Button></div>
          )}
          {(search.data?.length ?? 0) >= getEmployeeCompetencesQueryEmployeeIdsMax && (
            <p className="text-sm text-muted">{t('projects.refineName')}</p>
          )}
          {!!candidates.length && (
            <ul className="divide-y divide-line">
              {candidates.map((person) => {
                const name = `${person.firstName} ${person.lastName}`;
                const free = availability.data?.get(person.id);
                return (
                  <li key={person.id} className="grid gap-2 py-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-sans font-semibold">{name}</h3>
                        <p className="text-sm text-muted">{person.email}</p>
                        {free !== undefined && <p className="text-sm text-muted">{t('projects.free', { free: percent.format(free / 100) })}</p>}
                      </div>
                      <Button variant="secondary" aria-label={t('projects.selectNamed', { name })}
                        disabled={full} onClick={() => setSelected(person)}>{t('projects.select')}</Button>
                    </div>
                    {skills.data?.has(person.id) && <ProjectSkillList skills={skills.data.get(person.id) ?? []} limit={4} />}
                  </li>
                );
              })}
            </ul>
          )}
          {!!candidates.length && (
            <p role="status" className="text-sm text-muted empty:sr-only">
              {skills.isPending ? t('loading')
                : skills.isError ? t('projects.skillsError')
                  : availability.isError ? t('projects.availabilityError') : ''}
            </p>
          )}
          {!!candidates.length && (skills.isError || availability.isError) && (
            <div><Button variant="secondary" onClick={() => {
              if (skills.isError) void skills.refetch();
              if (availability.isError) void availability.refetch();
            }}>{t('retryAction')}</Button></div>
          )}
        </>
      )}
    </Modal>
  );
}
