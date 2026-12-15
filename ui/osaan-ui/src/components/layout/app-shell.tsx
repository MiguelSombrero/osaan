'use client';

import { useTranslation } from 'react-i18next';
import { BottomNav } from './bottom-nav';
import { Container } from './container';
import { Footer } from './footer';
import { NavBar } from './nav-bar';

interface AppShellProps {
  children: React.ReactNode;
  /** A full-width band above the content: the page's header, or home's hero */
  header?: React.ReactNode;
  /** False on the sign-in pages, which have no session to show */
  account?: boolean;
  containerClassName?: string;
  /** The content runs edge to edge and lays itself out, as a page with a side panel does */
  bleed?: boolean;
}

function AppShell({ children, header, account = true, containerClassName, bleed = false }: AppShellProps) {
  const { t } = useTranslation();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <a
        href="#main"
        className="on-frame absolute -top-20 left-2 z-50 rounded-full bg-accent px-4 py-2.5 text-sm font-medium text-accent-text focus:top-2"
        suppressHydrationWarning
      >
        {t('skipToContent')}
      </a>
      <NavBar account={account} />
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col outline-none">
        {header}
        {bleed ? (
          <div className="flex flex-1 flex-col">{children}</div>
        ) : (
          <div className="flex-1 py-6">
            <Container className={containerClassName}>{children}</Container>
          </div>
        )}
      </main>
      <Footer account={account} />
      {account && <BottomNav />}
    </div>
  );
}

export { AppShell };
