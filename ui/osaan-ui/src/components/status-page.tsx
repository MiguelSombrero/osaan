import type { ReactNode } from 'react';
import { AppShell } from '@/components/layout/app-shell';

const ICONS = {
  key: <path d="M10.8 12.2 20 3m-4 4 3 3M12 15a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />,
  alert: (
    <>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </>
  ),
  plug: <path d="M9 2v6m6-6v6M6 8h12v4a6 6 0 0 1-12 0V8zm6 10v4" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </>
  ),
};

interface StatusPageProps {
  icon: keyof typeof ICONS;
  /** `error` for a failure, `info` for a step on the way */
  tone?: 'error' | 'info';
  title: string;
  /** The message: what happened and what to do */
  children: ReactNode;
  /** Links and buttons, one line each on a phone */
  actions?: ReactNode;
  /** True where the visitor may be signed in, so the shell shows the navigation */
  account?: boolean;
}

/** The page for a visitor who is not on an ordinary page: sign-in, a failure, an address with nothing at it */
export function StatusPage({ icon, tone = 'error', title, children, actions, account = false }: StatusPageProps) {
  return (
    <AppShell account={account}>
      <div className="mx-auto flex w-full max-w-[30rem] flex-col items-center gap-3 rounded-card bg-surface p-8 text-center shadow-card md:my-10">
        <div
          className={
            tone === 'error'
              ? 'flex h-12 w-12 items-center justify-center rounded-full bg-error-soft text-error'
              : 'flex h-12 w-12 items-center justify-center rounded-full bg-brand-soft text-brand'
          }
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICONS[icon]}
          </svg>
        </div>
        <h1 className="font-display text-3xl font-semibold text-brand">{title}</h1>
        <div className="text-muted">{children}</div>
        {actions && <div className="mt-3 flex w-full flex-col gap-2.5 md:flex-row md:justify-center">{actions}</div>}
      </div>
    </AppShell>
  );
}
