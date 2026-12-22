'use client';

import { useTranslation } from 'react-i18next';
import { bestFirst } from '@/components/competences/competence-profile-panel';
import { Button } from '@/components/ui';
import { RatingBar } from '@/components/ui/rating-bar';
import type { Competence } from '@/types/api';

export function ProjectSkillList({ skills, limit }: { skills: Competence[]; limit?: number }) {
  const { t } = useTranslation();
  if (!skills.length) return <p className="text-sm text-muted">{t('projects.noSkills')}</p>;
  return (
    <ul className="divide-y divide-line" aria-label={t('skills')}>
      {bestFirst(skills).slice(0, limit).map((skill) => (
        <li key={skill.id} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1 text-sm">
          <span>{skill.skillName}</span>
          <span className="inline-flex max-w-full flex-wrap items-center gap-2 text-muted">
            <RatingBar rating={skill.rating} />
            <span aria-hidden="true" className="min-w-[5.25rem]">{t(`rating${skill.rating}`)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ProjectSkillsOverview({ profiles, pending, failed, retry }: {
  profiles: Map<string | undefined, Competence[]> | undefined;
  pending: boolean;
  failed: boolean;
  retry: () => void;
}) {
  const { t, i18n } = useTranslation();
  const summary = new Map<string, { count: number; best: number }>();
  for (const profile of profiles?.values() ?? []) {
    for (const skill of profile) {
      const current = summary.get(skill.skillName) ?? { count: 0, best: 0 };
      summary.set(skill.skillName, { count: current.count + 1, best: Math.max(current.best, skill.rating) });
    }
  }
  const featured = [...summary].sort(([a, first], [b, second]) =>
    second.count - first.count || second.best - first.best || a.localeCompare(b, i18n.language)).slice(0, 4);

  return (
    <section className="grid gap-3 rounded-card bg-surface p-5 shadow-card md:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl font-semibold text-brand">{t('projects.teamSkills')}</h2>
        {!!summary.size && <p className="text-sm text-muted">{t('projects.skillCount', { count: summary.size })}</p>}
      </div>
      <p role="status" className={featured.length ? 'sr-only' : 'text-sm text-muted'}>
        {pending ? t('loading') : failed ? t('projects.skillsError') : !featured.length ? t('projects.noTeamSkills') : ''}
      </p>
      {failed && <div><Button variant="secondary" onClick={retry}>{t('retryAction')}</Button></div>}
      {!!featured.length && (
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {featured.map(([name, skill]) => (
            <li key={name} className="grid content-start gap-1 rounded-field bg-tint p-3 text-sm">
              <strong className="text-brand">{name}</strong>
              <span className="text-muted">{t('projects.skillCoverage', { count: skill.count, best: skill.best })}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
