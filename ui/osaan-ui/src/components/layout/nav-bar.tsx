'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { LanguageToggle } from '@/components/language-selector';
import { Button } from '@/components/ui/button';
import { useAppSession } from '@/hooks/use-app-session';
import { useNavLinks } from '@/hooks/use-nav-links';
import { Container } from './container';
import { UserMenu } from './user-menu';

/** The links and the account from the tablet width up; sign-in and language at every width */
function HeaderControls() {
  const { t } = useTranslation();
  const { status, isAuthenticated, isLoading, signIn } = useAppSession();
  const { links } = useNavLinks();

  if (isLoading || status === 'unavailable') return null;

  if (!isAuthenticated) {
    return (
      <div className="ml-auto flex items-center gap-2">
        <LanguageToggle />
        <Button variant="accent" size="sm" onClick={() => signIn()} suppressHydrationWarning>
          {t('login')}
        </Button>
      </div>
    );
  }

  return (
    <>
      <nav className="hidden self-stretch gap-6 md:flex" aria-label={t('mainNavigation')}>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={link.current ? 'page' : undefined}
            className="inline-flex items-center border-y-[3px] border-transparent text-sm font-medium transition-colors hover:border-b-frame-text aria-[current=page]:border-b-accent aria-[current=page]:text-accent"
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="ml-auto hidden md:block">
        <UserMenu />
      </div>
    </>
  );
}

function NavBar({ account }: { account: boolean }) {
  return (
    <header className="on-frame border-b-[3px] border-accent bg-frame text-frame-text">
      <Container className="flex min-h-15 items-center gap-x-8">
        <Link href="/" className="shrink-0 py-2 font-display text-xl font-semibold transition-colors hover:text-accent">
          Osaan<span aria-hidden="true" className="text-accent">.</span>
        </Link>
        {account && <HeaderControls />}
      </Container>
    </header>
  );
}

export { NavBar };
