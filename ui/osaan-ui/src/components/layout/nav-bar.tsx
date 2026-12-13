'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import LanguageSelector from '@/components/language-selector';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { useAppSession } from '@/hooks/use-app-session';

interface NavLink {
  href: string;
  label: string;
}

async function readManagerAccess({ signal }: { signal: AbortSignal }): Promise<boolean> {
  const response = await fetch('/api/auth/manager', { signal });
  if (!response.ok) return false;
  const permissions = (await response.json()) as { isManager: boolean };
  return permissions.isManager === true;
}

function NavBar() {
  const { t } = useTranslation();
  const { isAuthenticated, isLoading, userId, signIn, signOut } = useAppSession();
  const { data: isManager } = useQuery({
    queryKey: ['manager-access', userId],
    queryFn: readManagerAccess,
    enabled: isAuthenticated,
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: true,
    retry: false,
  });
  const pathname = usePathname();

  const links: NavLink[] = [
    { href: '/competences', label: t('mySkills') },
    ...(isManager
      ? [
          { href: '/manager', label: t('findTalent') },
          { href: '/subscriptions', label: t('subscriptions') },
        ]
      : []),
  ];

  return (
    <header className="on-frame sticky top-0 z-40 bg-frame text-frame-text border-b-[3px] border-accent">
      <div className="max-w-7xl mx-auto px-[var(--page-x)]">
        <div className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-2 py-2.5">
          <Link
            href="/"
            className="font-display text-xl font-semibold text-frame-text hover:text-accent transition-colors shrink-0"
          >
            Osaan<span aria-hidden="true" className="text-accent">.</span>
          </Link>

          {isAuthenticated && (
            <nav className="order-last flex w-full flex-wrap items-center gap-1 sm:order-none sm:w-auto" aria-label={t('mainNavigation')}>
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={cn(
                    'px-3 py-1.5 rounded-full text-sm font-medium font-sans transition-colors duration-150',
                    pathname === link.href
                      ? 'bg-accent text-accent-text'
                      : 'text-frame-text hover:bg-frame-hover'
                  )}
                >
                  {link.label}
                </Link>
              ))}
            </nav>
          )}

          <div className="flex items-center gap-2 ml-auto">
            <LanguageSelector />
            {!isLoading && (
              <Button
                variant="frame"
                size="sm"
                onClick={() => (isAuthenticated ? signOut() : signIn())}
                suppressHydrationWarning
              >
                {isAuthenticated ? t('logout') : t('login')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

export { NavBar };
