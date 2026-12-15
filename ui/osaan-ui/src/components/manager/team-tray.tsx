'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Container } from '@/components/layout/container';
import { RatingBar } from '@/components/ui/rating-bar';
import type { EmployeeSearchResult } from '@/types/api';

interface TeamTrayProps {
  team: EmployeeSearchResult[];
  onRemove: (employeeId: string) => void;
}

const bestSkillsFirst = (employee: EmployeeSearchResult) =>
  [...employee.matchedSkills].sort((a, b) => b.rating - a.rating || a.skillName.localeCompare(b.skillName, 'fi'));

function RemoveIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

/** The team so far, docked at the bottom of the screen: its people as chips, and each one's skills when opened */
function TeamTray({ team, onRemove }: TeamTrayProps) {
  const { t } = useTranslation();
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const trayRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const expanded = open && team.length > 0;

  // Left open, the panel would hide whatever the focus reaches on the page behind it
  useEffect(() => {
    if (!expanded) return;
    const closeOutside = (e: Event) => {
      if (!trayRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [expanded]);

  const remove = (employeeId: string) => {
    // The button pressed goes with the person, so the focus would fall to the page
    (team.length > 1 ? toggleRef.current : trayRef.current)?.focus();
    if (team.length <= 1) setOpen(false);
    onRemove(employeeId);
  };

  const removeButton = (employee: EmployeeSearchResult, className: string) => (
    <button
      type="button"
      onClick={() => remove(employee.id)}
      aria-label={t('removeFromTeamNamed', { name: `${employee.firstName} ${employee.lastName}` })}
      className={className}
    >
      <RemoveIcon />
    </button>
  );

  return (
    <div
      ref={trayRef}
      tabIndex={-1}
      role="region"
      data-team-tray
      aria-label={t('myTeam')}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          setOpen(false);
          toggleRef.current?.focus();
        }
      }}
      className="fixed inset-x-0 bottom-[var(--bottom-nav)] z-30 border-t-2 border-brand bg-surface shadow-lifted outline-none"
    >
      <p role="status" className="sr-only">
        {team.length > 0 ? t('teamCountStatus', { count: team.length }) : ''}
      </p>

      {expanded && (
        <div id={panelId} className="max-h-[min(68dvh,34rem)] overflow-y-auto border-b border-line bg-background py-4">
          <Container>
            <h2 className="mb-3 font-display text-lg font-semibold">{t('myTeam')}</h2>
            <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(17rem,1fr))]">
              {team.map((employee) => (
                <li key={employee.id}>
                  <article className="rounded-card bg-surface p-4 shadow-card">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 [overflow-wrap:anywhere]">
                        <h3 className="font-display text-base font-medium leading-snug">
                          {employee.firstName} {employee.lastName}
                        </h3>
                        <p className="text-xs text-muted font-sans">{employee.email}</p>
                      </div>
                      {removeButton(employee, 'grid size-8 shrink-0 place-items-center rounded-full hover:bg-tint')}
                    </div>
                    <ul aria-label={t('skills')} className="mt-3 space-y-1.5 border-t border-line pt-3">
                      {bestSkillsFirst(employee).map((skill) => (
                        <li key={skill.skillId} className="flex items-center justify-between gap-3 text-sm font-sans">
                          <span className="truncate">{skill.skillName}</span>
                          <RatingBar rating={skill.rating} />
                        </li>
                      ))}
                    </ul>
                  </article>
                </li>
              ))}
            </ul>
          </Container>
        </div>
      )}

      <Container className="flex items-center gap-3 py-2.5">
        <button
          ref={toggleRef}
          type="button"
          disabled={team.length === 0}
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-control bg-surface px-3 text-sm font-medium text-foreground font-sans hover:bg-tint disabled:border-transparent disabled:bg-disabled disabled:text-disabled-text"
        >
          {t('myTeam')}
          {team.length > 0 && (
            <>
              <span className="rounded-full bg-brand-soft px-2 text-sm font-semibold text-brand">{team.length}</span>
              <span>{t(expanded ? 'hideTeam' : 'showTeam')}</span>
            </>
          )}
        </button>

        {team.length === 0 ? (
          <p className="text-sm text-muted font-sans">{t('teamEmpty')}</p>
        ) : (
          <ul className="hidden min-w-0 flex-1 gap-2 overflow-x-auto p-0.5 md:flex">
            {team.map((employee) => (
              <li
                key={employee.id}
                className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-brand-soft py-0.5 pl-3 pr-0.5 text-sm font-medium text-brand font-sans"
              >
                {employee.firstName} {employee.lastName}
                {removeButton(employee, 'grid size-7 place-items-center rounded-full hover:bg-surface')}
              </li>
            ))}
          </ul>
        )}
      </Container>
    </div>
  );
}

export { TeamTray };
