'use client';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from '@/components/ui';
import { RatingBar } from '@/components/ui/rating-bar';
import type { EmployeeSearchResult } from '@/types/api';

interface EmployeeResultCardProps {
  employee: EmployeeSearchResult;
  selected: boolean;
  onToggle: (employee: EmployeeSearchResult) => void;
}

function EmployeeResultCard({ employee, selected, onToggle }: EmployeeResultCardProps) {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'bg-surface rounded-card border shadow-card p-4 transition-all duration-150',
        selected
          ? 'border-brand border-2 bg-tint'
          : 'border-line hover:border-control'
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-sans font-medium text-foreground truncate">
            {employee.firstName} {employee.lastName}
          </p>
          <p className="text-xs text-muted font-sans truncate mt-0.5">{employee.email}</p>
        </div>
        <Button
          variant={selected ? 'secondary' : 'primary'}
          size="sm"
          onClick={() => onToggle(employee)}
          className="shrink-0"
        >
          {selected ? t('removeFromList') : t('addToList')}
        </Button>
      </div>
      {(employee.matchedSkills?.length ?? 0) > 0 && (
        <div className="mt-3 pt-3 border-t border-line space-y-2">
          {employee.matchedSkills.map((ms) => (
            <div key={ms.skillId} className="flex items-center gap-2">
              <span className="text-sm font-medium text-foreground font-sans flex-1 min-w-0 truncate">
                {ms.skillName}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <RatingBar rating={ms.rating} />
                <span className="text-xs text-muted font-sans">
                  {t(`rating${ms.rating}`, { defaultValue: String(ms.rating) })}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { EmployeeResultCard };
