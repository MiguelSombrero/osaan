'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useAppSession } from '@/hooks/use-app-session';
import { useNavLinks } from '@/hooks/use-nav-links';
import { AccountActions, AccountHead } from './account';
import { Icon } from './icon';

const barItem =
  'flex min-h-13 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-md wrap-anywhere text-center text-[0.72rem] leading-tight text-muted';

/** The phone's navigation: the links in a bar under the thumb, and a sheet with everything */
function BottomNav() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAppSession();
  const { links, pages } = useNavLinks();
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  if (!isAuthenticated) return null;

  // Closed before it is removed, so that the browser gives focus back to the menu button
  const close = () => {
    dialog.current?.close();
    setOpen(false);
  };

  return (
    <>
      {/* data-bottom-nav: globals.css keeps room for the bar under the page */}
      <nav
        data-bottom-nav
        aria-label={t('mainNavigation')}
        className="on-surface fixed inset-x-0 bottom-0 z-40 flex border-t-2 border-brand bg-surface px-1 py-1.5 shadow-lifted md:hidden"
      >
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.current ? 'page' : undefined}
            className={`${barItem} aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-brand`}
          >
            <Icon name={link.icon} />
            {link.label}
          </Link>
        ))}
        <button type="button" className={barItem} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <Icon name="menu" />
          {t('menu')}
        </button>
      </nav>

      {open && (
        <dialog
          ref={dialog}
          aria-label={t('menu')}
          onClose={() => setOpen(false)}
          // A click on the backdrop reaches the dialog itself; one inside, its content
          onClick={(event) => {
            if (event.target === dialog.current) close();
          }}
          className="sheet-in on-surface mx-auto mb-0 mt-auto w-full max-w-md rounded-t-card bg-surface p-0 text-foreground shadow-lifted backdrop:bg-foreground/40"
        >
          <div className="p-2.5">
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={close}
                aria-label={t('closeMenu')}
                className="order-last grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-tint"
              >
                <Icon name="close" />
              </button>
              <AccountHead />
            </div>
            <nav aria-label={t('menu')}>
              {pages.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={close}
                  aria-current={link.current ? 'page' : undefined}
                  className="flex min-h-11 items-center gap-3 rounded-md px-3 text-sm hover:bg-tint aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-brand"
                >
                  <Icon name={link.icon} />
                  {link.label}
                </Link>
              ))}
            </nav>
            <hr className="my-1.5 border-line" />
            <AccountActions />
          </div>
        </dialog>
      )}
    </>
  );
}

export { BottomNav };
