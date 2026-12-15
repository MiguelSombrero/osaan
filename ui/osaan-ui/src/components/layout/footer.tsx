'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { useAppSession } from '@/hooks/use-app-session';
import { useNavLinks } from '@/hooks/use-nav-links';
import { Container } from './container';

function FooterNav() {
  const { t } = useTranslation();
  const { isAuthenticated } = useAppSession();
  const { pages } = useNavLinks();

  if (!isAuthenticated) return null;

  return (
    <nav aria-label={t('footerNavigation')} className="flex flex-wrap gap-x-5 gap-y-1">
      {pages.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          aria-current={link.current ? 'page' : undefined}
          className="inline-flex min-h-7 items-center underline underline-offset-4 hover:text-accent"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

function Footer({ account }: { account: boolean }) {
  const { t } = useTranslation();

  return (
    <footer className="on-frame bg-frame pt-7 pb-[calc(1.75rem+var(--bottom-nav))] text-sm text-frame-text [body:has([data-save-bar=open])_&]:pb-[calc(9rem+var(--bottom-nav))] [body:has([data-team-tray])_&]:pb-[calc(5.5rem+var(--bottom-nav))]">
      <Container className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <p suppressHydrationWarning>Osaan — {t('competenceManagement')}</p>
        {account && <FooterNav />}
      </Container>
    </footer>
  );
}

export { Footer };
