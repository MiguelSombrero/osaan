'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { RatingSegment } from '@/components/ui/rating-bar';
import { SkillCombobox } from '@/components/subscriptions/skill-combobox';
import type { Rating } from '@/types/rating';

/** How many skills one search takes: today's endpoint looks for a single one */
const MAX_CONDITIONS = 1;
const LEVELS: Rating[] = [1, 2, 3, 4, 5];
const DEFAULT_LEVEL: Rating = 3;

interface Condition {
  skillId: string;
  skillName: string;
  minRating: Rating;
}

interface ConditionsBoxProps {
  onSearch: (params: { skillName: string; minRating: number }) => void;
  isLoading?: boolean;
}

function ConditionsBox({ onSearch, isLoading }: ConditionsBoxProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const errorId = useId();
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [text, setText] = useState('');
  const [typedWithoutChoosing, setTypedWithoutChoosing] = useState(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const focusLevelOf = useRef<string | null>(null);
  const focusField = useRef(false);

  const full = conditions.length >= MAX_CONDITIONS;

  // A button that was there is gone, so focus would fall to the page: put it where the user goes on
  useEffect(() => {
    if (focusLevelOf.current) {
      document.querySelector<HTMLElement>(`[data-level-of="${focusLevelOf.current}"][aria-pressed="true"]`)?.focus();
      focusLevelOf.current = null;
    }
    if (focusField.current) {
      fieldRef.current?.querySelector('input')?.focus();
      focusField.current = false;
    }
  });

  const levelName = (rating: number) => t(`rating${rating}`, { defaultValue: String(rating) });
  const levelText = (rating: number) =>
    rating < 5 ? t('ratingOrHigher', { level: levelName(rating) }) : levelName(rating);

  const add = (skill: { id: string; name: string }) => {
    setConditions((prev) => [...prev, { skillId: skill.id, skillName: skill.name, minRating: DEFAULT_LEVEL }]);
    setText('');
    setTypedWithoutChoosing(false);
    focusLevelOf.current = skill.id;
  };

  const setLevel = (skillId: string, minRating: Rating) =>
    setConditions((prev) => prev.map((c) => (c.skillId === skillId ? { ...c, minRating } : c)));

  const remove = (skillId: string) => {
    setConditions((prev) => prev.filter((c) => c.skillId !== skillId));
    focusField.current = true;
  };

  const search = () => {
    const [condition] = conditions;
    if (condition) onSearch({ skillName: condition.skillName, minRating: condition.minRating });
  };

  const showError = typedWithoutChoosing && text.trim() !== '';

  return (
    <div>
      {conditions.length > 0 && (
        <ul aria-label={t('conditions')} className="mb-3">
          {conditions.map((c) => (
            <li
              key={c.skillId}
              className="grid grid-cols-[minmax(0,1fr)_auto_2rem] items-center gap-x-2 border-b border-line py-2"
            >
              <div className="min-w-0">
                <p className="truncate font-sans font-semibold text-foreground">{c.skillName}</p>
                <p className="text-xs text-muted font-sans">{levelText(c.minRating)}</p>
              </div>
              <div role="group" aria-label={t('conditionLevel', { skill: c.skillName })} className="flex">
                {LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    data-level-of={c.skillId}
                    aria-pressed={c.minRating === level}
                    aria-label={`${level} — ${levelName(level)}`}
                    onClick={() => setLevel(c.skillId, level)}
                    className="grid h-8 w-6 place-items-center rounded-md"
                  >
                    <RatingSegment level={level} rating={c.minRating} />
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-label={t('removeCondition', { skill: c.skillName })}
                onClick={() => remove(c.skillId)}
                className="grid size-8 place-items-center rounded-full text-foreground hover:bg-tint"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      {!full && (
        <div
          ref={fieldRef}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setTypedWithoutChoosing(true);
          }}
        >
          <label htmlFor={fieldId} className="sr-only">
            {t('addSkillCondition')}
          </label>
          <SkillCombobox
            variant="field"
            id={fieldId}
            value={text}
            onChange={(next) => {
              setText(next);
              setTypedWithoutChoosing(false);
            }}
            onSelect={add}
            placeholder={t('addSkillCondition') + '…'}
            invalid={showError}
            describedBy={showError ? errorId : undefined}
          />
          {showError && (
            <p id={errorId} className="mt-1.5 text-sm text-error font-sans">
              {t('chooseFromCatalogue')}
            </p>
          )}
        </div>
      )}

      <Button
        type="button"
        variant="primary"
        size="md"
        className="mt-4"
        disabled={conditions.length === 0}
        loading={isLoading}
        onClick={search}
      >
        {t('searchEmployees')}
      </Button>
    </div>
  );
}

export { ConditionsBox };
