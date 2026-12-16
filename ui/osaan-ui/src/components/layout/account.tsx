'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslation } from 'react-i18next';
import { LanguageChoice } from '@/components/language-selector';
import { useAppSession } from '@/hooks/use-app-session';
import { Icon } from './icon';

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

/** Who is signed in */
export function AccountHead() {
  const { userName, userEmail } = useAppSession();

  return (
    <div className="flex items-center gap-2.5 p-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-xs font-medium text-brand-text" aria-hidden="true">
        {initials(userName ?? '')}
      </span>
      <span className="min-w-0">
        <span className="block font-medium leading-tight">{userName}</span>
        <span className="block break-words text-xs text-muted">{userEmail}</span>
      </span>
    </div>
  );
}

/** The profile, the language choice and sign-out */
export function AccountActions() {
  const { t } = useTranslation();
  const { signOut } = useAppSession();
  const pathname = usePathname();

  return (
    <>
      <Link
        href="/profile"
        aria-current={pathname === '/profile' ? 'page' : undefined}
        className="flex min-h-11 items-center gap-2.5 rounded-md px-3 text-sm hover:bg-tint aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-brand"
      >
        <Icon name="user" />
        {t('profile')}
      </Link>
      <LanguageChoice />
      <button type="button" onClick={signOut} className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 text-sm hover:bg-tint">
        <Icon name="signOut" />
        {t('logout')}
      </button>
    </>
  );
}
