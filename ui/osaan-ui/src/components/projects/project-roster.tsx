'use client';

import Link from 'next/link';
import { useCallback, useId, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import type { MemberResponse } from '@/api/generated/projects/projects.schemas';
import { Button } from '@/components/ui';
import { apiErrorMessage } from '@/lib/api-error-message';
import type { Competence } from '@/types/api';
import { AllocationEditor } from './allocation-editor';
import { ProjectSkillList } from './project-skills';

export function ProjectRoster({ members, count, full, profiles, headingRef, onChange, onRemove, onStaleProject }: {
  members: MemberResponse[];
  count: number;
  full: boolean;
  profiles: Map<string | undefined, Competence[]> | undefined;
  headingRef: RefObject<HTMLHeadingElement | null>;
  onChange: (member: MemberResponse, allocation: number) => Promise<void>;
  onRemove: (member: MemberResponse) => Promise<void>;
  onStaleProject: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const sorted = members.toSorted((a, b) => a.firstName.localeCompare(b.firstName, i18n.language)
    || a.lastName.localeCompare(b.lastName, i18n.language));
  return (
    <section aria-labelledby={headingId} className="grid gap-3 rounded-card bg-surface p-5 shadow-card md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} tabIndex={-1} ref={headingRef} className="font-display text-2xl font-semibold text-brand">
          {t('projects.members')}
        </h2>
        <span className="text-sm">{t('projects.places', { count })}</span>
      </div>
      {full && <p className="rounded-field bg-tint p-3 text-sm">{t('projects.full')}</p>}
      {sorted.length ? (
        <ul className="divide-y divide-line">
          {sorted.map((member) => <MemberRow key={member.employeeId} member={member}
            skills={profiles?.get(member.employeeId)} onChange={onChange} onRemove={onRemove} onStaleProject={onStaleProject} />)}
        </ul>
      ) : <p className="text-sm text-muted">{t('projects.emptyRoster')}</p>}
    </section>
  );
}

function MemberRow({ member, skills, onChange, onRemove, onStaleProject }: {
  member: MemberResponse;
  skills: Competence[] | undefined;
  onChange: (member: MemberResponse, allocation: number) => Promise<void>;
  onRemove: (member: MemberResponse) => Promise<void>;
  onStaleProject: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<unknown>();
  const removal = useRef(false);
  const editButton = useRef<HTMLButtonElement>(null);
  const focusEditor = useCallback((heading: HTMLHeadingElement | null) => heading?.focus(), []);
  const name = `${member.firstName} ${member.lastName}`;
  const allocation = new Intl.NumberFormat(i18n.language, { style: 'percent' }).format(member.allocation / 100);

  function closeEditor() {
    setEditing(false);
    requestAnimationFrame(() => editButton.current?.focus());
  }

  async function remove() {
    if (removal.current) return;
    removal.current = true;
    setRemoving(true);
    setError(undefined);
    try {
      await onRemove(member);
    } catch (error) {
      setError(error);
    } finally {
      removal.current = false;
      setRemoving(false);
    }
  }

  return (
    <li className="grid gap-x-3 gap-y-1 py-2 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0">
        <Link href={`/profile/${member.employeeId}`} className="inline-flex min-h-11 items-center font-semibold text-action underline underline-offset-4">
          {name}
        </Link>
        <details>
          <summary className="min-h-11 cursor-pointer py-2.5 text-sm text-brand hover:underline">
            {t('skills')}<span className="sr-only">, {name}</span>
          </summary>
          <div className="grid max-w-2xl gap-2 rounded-field bg-tint p-3">
            {skills ? <ProjectSkillList skills={skills} /> : <p className="text-sm text-muted">{t('projects.skillsUnavailable')}</p>}
          </div>
        </details>
      </div>
      <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1 md:self-start">
        <span className="text-sm font-semibold">{allocation}</span>
        <Button ref={editButton} variant="ghost" size="sm" onClick={() => setEditing(true)} disabled={editing || removing}
          aria-label={t('projects.editAllocationNamed', { name })}>{t('projects.edit')}</Button>
        <Button variant="ghost" size="sm" loading={removing} disabled={editing}
          aria-label={t('projects.removeNamed', { name })} onClick={() => void remove()}>{t('projects.remove')}</Button>
      </div>
      <p role="alert" className="text-sm text-error empty:sr-only md:col-span-2">{error ? apiErrorMessage(error, t) : ''}</p>
      <p role="status" className="sr-only">{removing ? t('projects.removingNamed', { name }) : ''}</p>
      {editing && (
        <div className="grid gap-3 rounded-field border border-line p-3 md:col-span-2">
          <h3 ref={focusEditor} tabIndex={-1} className="font-display text-lg font-semibold text-brand">
            {t('projects.editAllocationNamed', { name })}
          </h3>
          <AllocationEditor employeeId={member.employeeId} current={member.allocation}
            onStaleProject={onStaleProject} onCancel={closeEditor} onSave={async (allocation) => {
              await onChange(member, allocation);
              closeEditor();
            }} />
        </div>
      )}
    </li>
  );
}
