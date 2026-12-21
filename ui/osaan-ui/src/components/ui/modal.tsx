'use client';

import { useEffect, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { Button } from './button';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  onOpen?: () => void;
  /** False while something is under way that closing would cut short: Escape, the backdrop and the close button then do nothing */
  dismissible?: boolean;
  title: string;
  description?: string;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

function Modal({ open, onClose, onOpen, dismissible = true, title, description, children, footer, className, bodyClassName }: ModalProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const openerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;
    if (!dialog.open) {
      openerRef.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
      onOpen?.();
    }
    // Removed from the page rather than closed, a dialog does not hand focus back itself
    return () => {
      if (document.activeElement === document.body) openerRef.current?.focus();
    };
  }, [open, onOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const handler = () => onClose();
    dialog.addEventListener('close', handler);
    return () => dialog.removeEventListener('close', handler);
  }, [onClose]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={cn(
        'rounded-card border border-line bg-surface shadow-lifted',
        'p-0 w-full max-w-md backdrop:bg-foreground/30 backdrop:backdrop-blur-xs',
        'open:animate-in',
        className
      )}
      // Chromium stops honouring a cancelled Escape after a few presses, so `closedby` holds the dialog;
      // the cancel handler guards browsers that ignore it. A dismissible dialog sets none: the default is right.
      closedby={dismissible ? undefined : 'none'}
      onCancel={(e) => {
        // Keep React in charge of closing so Escape followed by Enter can reopen immediately.
        e.preventDefault();
        if (dismissible) onClose();
      }}
      onClick={(e) => {
        if (dismissible && e.target === dialogRef.current) onClose();
      }}
    >
      <div className="flex items-start justify-between px-6 pt-5 pb-4 border-b border-line">
        <div className="min-w-0 wrap-anywhere">
          <h2 id={titleId} className="font-display text-lg font-semibold">{title}</h2>
          {description && (
            <p className="mt-1 text-sm text-muted font-sans">{description}</p>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="ml-4 shrink-0 -mr-1 -mt-0.5"
          onClick={onClose}
          disabled={!dismissible}
          aria-label={t('closeDialog')}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </Button>
      </div>
      {children && (
        <div className={cn('px-6 py-5', bodyClassName)}>{children}</div>
      )}
      {footer && (
        <div className="px-6 pb-5 pt-2 flex items-center justify-end gap-3">
          {footer}
        </div>
      )}
    </dialog>
  );
}

export { Modal };
