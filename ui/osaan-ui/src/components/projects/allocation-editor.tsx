'use client';

import { useId, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import {
  addMemberBodyAllocationMax, addMemberBodyAllocationMin, addMemberBodyAllocationMultipleOf,
} from '@/api/generated/zod/projects';
import { Button } from '@/components/ui';
import { useProjectAvailability } from '@/hooks/use-project-staffing';
import { apiErrorMessage } from '@/lib/api-error-message';
import { projectProblem } from './project-problem';

const step = addMemberBodyAllocationMultipleOf;
export const allocations = Array.from({
  length: 1 + (addMemberBodyAllocationMax - addMemberBodyAllocationMin) / step,
}, (_, index) => addMemberBodyAllocationMin + step * index);

const capacityExceeded = 'urn:osaan:problem:allocation-capacity-exceeded';
const failureMessages: Record<string, string> = {
  'urn:osaan:problem:allocation-invalid': 'projects.invalidAllocation',
  'urn:osaan:problem:project-full': 'projects.full',
  'urn:osaan:problem:employee-already-in-project': 'projects.alreadyMember',
  'urn:osaan:problem:employee-unknown': 'projects.unknownEmployee',
};

export function AllocationEditor({ employeeId, current, onSave, onCancel, disabled, onStaleProject }: {
  employeeId: string;
  current?: number;
  onSave: (allocation: number) => Promise<void>;
  onCancel: () => void;
  disabled?: boolean;
  onStaleProject: () => Promise<void>;
}) {
  const { t, i18n } = useTranslation();
  const id = useId();
  const availability = useProjectAvailability([employeeId]);
  const free = availability.data?.get(employeeId);
  const max = free === undefined ? undefined : Math.min(addMemberBodyAllocationMax, free + (current ?? 0));
  const [entered, setEntered] = useState<number>();
  const [failure, setFailure] = useState<unknown>();
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const value = entered ?? current ?? Math.min(60, Math.floor((max ?? 0) / step) * step);
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' });
  const format = (amount: number) => percent.format(amount / 100);
  const type = projectProblem(failure);
  const conflict = type === capacityExceeded;
  const error = conflict
    ? availability.isFetching || availability.isError || free === undefined || max === undefined
      ? t('projects.capacityChanged')
      : t('projects.capacityRefused', { free: format(free), max: format(max) })
    : type && failureMessages[type] ? t(failureMessages[type]) : failure ? apiErrorMessage(failure, t) : '';
  const canSave = !disabled && !availability.isFetching && !availability.isError && max !== undefined && value <= max;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current || !canSave) return;
    submitting.current = true;
    setEntered(value);
    setFailure(undefined);
    setSaving(true);
    try {
      await onSave(value);
    } catch (error) {
      setFailure(error);
      const problem = projectProblem(error);
      if (problem === capacityExceeded) {
        await Promise.all([availability.refetch(), onStaleProject()]);
      } else if (problem === 'urn:osaan:problem:project-full' || problem === 'urn:osaan:problem:employee-already-in-project') {
        await onStaleProject();
      }
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form className="grid gap-3" onSubmit={(event) => void submit(event)}>
      <p id={id + '-availability'} role="status" className="text-sm text-muted">
        {availability.isFetching ? t('projects.loadingAvailability')
          : availability.isError || free === undefined || max === undefined ? t('projects.availabilityError')
          : t(current === undefined ? 'projects.free' : 'projects.freeAndMaximum', { free: format(free), max: format(max) })}
      </p>
      {(availability.isError || (!availability.isFetching && free === undefined)) && (
        <div><Button type="button" variant="secondary" onClick={() => void availability.refetch()}>{t('retryAction')}</Button></div>
      )}
      <div className="grid gap-1">
        <label htmlFor={id} className="font-medium">{t('projects.allocation')}</label>
        <select id={id} className="min-h-11 w-full max-w-48 rounded-field border border-control bg-surface px-3 py-2"
          value={value} disabled={saving || max === undefined}
          aria-describedby={id + '-availability ' + id + '-error'} aria-invalid={Boolean(conflict && max !== undefined && value > max)}
          onChange={(event) => { setEntered(Number(event.target.value)); setFailure(undefined); }}>
          {allocations.map((allocation) => (
            <option key={allocation} value={allocation} disabled={max !== undefined && allocation > max}>
              {format(allocation)}
            </option>
          ))}
        </select>
      </div>
      <p id={id + '-error'} role="alert" className="text-sm text-error empty:sr-only">{error || ''}</p>
      <p role="status" className="sr-only">{saving ? t('projects.saving') : ''}</p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="h-auto min-h-11 max-w-full py-2" loading={saving} disabled={!canSave}>
          {t(saving ? 'projects.saving' : current === undefined ? 'projects.addToProject' : 'projects.save')}
        </Button>
        <Button type="button" variant="secondary" className="h-auto min-h-11 max-w-full py-2" onClick={onCancel} disabled={saving}>
          {t('cancel')}
        </Button>
      </div>
    </form>
  );
}
