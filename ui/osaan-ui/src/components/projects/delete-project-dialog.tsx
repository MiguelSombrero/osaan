'use client';

import { useCallback, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal } from '@/components/ui';
import { useDeleteProject } from '@/hooks/use-projects';
import { apiErrorMessage } from '@/lib/api-error-message';

export function DeleteProjectDialog({ id, name, onClose, onDeleted }: {
  id: string;
  name: string;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const { t } = useTranslation();
  const deletion = useDeleteProject();
  const submitting = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const focusCancel = useCallback(() => cancel.current?.focus(), []);

  function confirm() {
    if (submitting.current) return;
    submitting.current = true;
    deletion.mutate({ id }, {
      onSuccess: onDeleted,
      onSettled: () => { submitting.current = false; },
    });
  }

  return (
    <Modal open onClose={onClose} onOpen={focusCancel} dismissible={!deletion.isPending}
      title={t('projects.confirmDelete')} className="w-[calc(100%-2rem)] max-w-lg"
      bodyClassName="grid gap-4 wrap-anywhere">
      <p>{t('projects.deleteConsequences', { name })}</p>
      <p role="status" className="sr-only">{deletion.isPending ? t('projects.deleting') : ''}</p>
      <p role="alert" className="text-sm text-error empty:sr-only">{deletion.error ? apiErrorMessage(deletion.error, t) : ''}</p>
      <div className="flex flex-wrap gap-2">
        <Button ref={cancel} variant="secondary" disabled={deletion.isPending} onClick={onClose}>{t('cancel')}</Button>
        <Button variant="danger" loading={deletion.isPending} onClick={confirm}>
          {t(deletion.isPending ? 'projects.deleting' : 'projects.delete')}
        </Button>
      </div>
    </Modal>
  );
}
