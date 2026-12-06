'use client';

import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

type SpinnerSize = 'sm' | 'md' | 'lg';

interface SpinnerProps {
  size?: SpinnerSize;
  className?: string;
}

const sizeClasses: Record<SpinnerSize, string> = {
  sm: 'h-4 w-4 border-2',
  md: 'h-6 w-6 border-2',
  lg: 'h-8 w-8 border-[3px]',
};

function Spinner({ size = 'md', className }: SpinnerProps) {
  const { t } = useTranslation();
  return (
    <span
      role="status"
      aria-label={t('loading')}
      className={cn(
        'inline-block rounded-full border-stone-300 border-t-saffron-600 animate-spin',
        sizeClasses[size],
        className
      )}
    />
  );
}

export { Spinner };
export type { SpinnerProps };
