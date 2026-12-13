'use client';

import Link from 'next/link';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';

interface HomeCardProps {
  title: string;
  link?: { href: string; label: string };
  children: React.ReactNode;
}

function HomeCard({ title, link, children }: HomeCardProps) {
  return (
    <section className="min-w-0 rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {link && (
          <Link href={link.href} className="py-1 text-sm font-medium text-action underline underline-offset-4">
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** A card's failed read: announced, with a way to try again */
function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3 py-2">
      <p role="alert" className="text-sm text-error">
        {message}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t('retryAction')}
      </Button>
    </div>
  );
}

export { HomeCard, LoadFailed };
