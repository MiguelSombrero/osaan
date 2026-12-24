'use client';

import Link from 'next/link';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Container } from '@/components/layout/container';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/cn';

interface HomeSectionProps {
  title: string;
  link?: { href: string; label: string };
  className?: string;
  children: React.ReactNode;
}

/** A part of home, with room around it, named by its heading */
function HomeSection({ title, link, className, children }: HomeSectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn('py-16 md:py-28', className)}>
      <Container>
        <div className="mb-10 flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 md:mb-16">
          <h2 id={id} className="min-w-0 break-words font-display text-4xl font-semibold leading-[1.05] md:text-6xl">
            {title}
          </h2>
          {link && <HomeLink href={link.href}>{link.label}</HomeLink>}
        </div>
        {children}
      </Container>
    </section>
  );
}

function HomeLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-block py-1 font-medium text-action underline underline-offset-4">
      {children}
    </Link>
  );
}

/** A section's failed read: announced, with a way to try again */
function LoadFailed({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap items-center gap-3 py-2">
      <p role="alert" className="text-error">
        {message}
      </p>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {t('retryAction')}
      </Button>
    </div>
  );
}

export { HomeLink, HomeSection, LoadFailed };
