'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppSession } from '@/hooks/use-app-session';
import { AccountActions, AccountHead, initials } from './account';
import { Icon } from './icon';

/** The account menu of the top bar, from the tablet width up */
export function UserMenu() {
  const { t } = useTranslation();
  const { userName } = useAppSession();
  const [open, setOpen] = useState(false);
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const name = userName ?? '';

  // Listens on the document: Safari does not focus a button that is clicked, so
  // neither a blur nor a key press on the menu itself would be heard there
  useEffect(() => {
    if (!open) return;
    const closeIfOutside = (event: Event) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener('pointerdown', closeIfOutside);
    document.addEventListener('focusin', closeIfOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeIfOutside);
      document.removeEventListener('focusin', closeIfOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div ref={wrapper} className="relative">
      <button
        ref={button}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        // The initials shown come first, so that saying what is shown finds the button
        aria-label={`${initials(name)}, ${t('userMenu')}, ${name}`}
        className="flex min-h-10 items-center gap-2 rounded-full px-2 hover:bg-frame-hover"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-accent text-xs font-medium text-accent-text" aria-hidden="true">
          {initials(name)}
        </span>
        <Icon name="chevron" />
      </button>

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label={t('userMenu')}
          className="on-surface absolute right-0 top-full z-40 mt-2 w-64 rounded-card border border-line bg-surface p-1.5 text-foreground shadow-card"
          // A link to the page the user is on does not unmount the menu, so it is closed here
          onClick={(event) => {
            if ((event.target as Element).closest('a')) setOpen(false);
          }}
        >
          <AccountHead />
          <AccountActions />
        </div>
      )}
    </div>
  );
}
