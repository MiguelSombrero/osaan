'use client';

import Link from 'next/link';
import { useId } from 'react';
import { Container } from '@/components/layout/container';
import { buttonClasses } from '@/components/ui/button';
import { cn } from '@/lib/cn';
import { Seed } from './art';

interface InvitationProps {
  title: string;
  text: string;
  action: { href: string; label: string };
  /** Below another invitation, a smaller and quieter one */
  secondary?: boolean;
}

/** The full-width offer to create what the user does not have yet */
function Invitation({ title, text, action, secondary = false }: InvitationProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={secondary ? 'bg-brand-soft py-16' : 'on-frame bg-frame py-20 text-frame-text md:py-28'}>
      <Container className={secondary ? undefined : 'grid items-center gap-10 md:grid-cols-[1.3fr_1fr]'}>
        <div className="min-w-0">
          <h2
            id={id}
            className={cn(
              'hyphens-auto break-words font-display font-semibold leading-none',
              secondary ? 'text-3xl md:text-5xl' : 'max-w-[11ch] text-4xl text-frame-text md:max-w-[13ch] md:text-7xl'
            )}
          >
            {title}
          </h2>
          <p className="mb-8 mt-6 max-w-prose text-lg">{text}</p>
          <Link href={action.href} className={buttonClasses(secondary ? 'primary' : 'accent', 'lg', 'min-h-12')}>
            {action.label}
          </Link>
        </div>
        {!secondary && <Seed className="scroll-rise mx-auto w-full max-w-sm" />}
      </Container>
    </section>
  );
}

export { Invitation };
