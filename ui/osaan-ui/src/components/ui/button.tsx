'use client';

import { forwardRef } from 'react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent' | 'frame';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  leftIcon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-action text-action-text hover:bg-action-hover active:bg-action-hover disabled:bg-disabled disabled:text-disabled-text',
  secondary:
    'border border-control bg-surface text-foreground hover:bg-tint active:bg-tint disabled:border-transparent disabled:bg-disabled disabled:text-disabled-text',
  ghost:
    'bg-transparent text-foreground hover:bg-tint active:bg-tint disabled:text-disabled-text',
  danger:
    'bg-error text-error-text hover:opacity-90 active:opacity-90 disabled:bg-disabled disabled:text-disabled-text',
  // The two below sit on the plum frame
  accent:
    'bg-accent text-accent-text hover:bg-accent-hover active:bg-accent-hover disabled:bg-disabled disabled:text-disabled-text',
  frame:
    'bg-transparent text-frame-text hover:bg-frame-hover active:bg-frame-hover',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-sm gap-1.5',
  md: 'h-9 px-4 text-sm gap-2',
  lg: 'h-11 px-6 text-base gap-2',
};

/** The look of a Button, for a link: a button inside a link is one control with two tab stops */
function buttonClasses(variant: ButtonVariant = 'primary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center font-sans font-medium rounded-full',
    'transition-colors duration-150 cursor-pointer select-none',
    'disabled:cursor-not-allowed',
    variantClasses[variant],
    sizeClasses[size],
    className
  );
}

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      leftIcon,
      className,
      disabled,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={buttonClasses(variant, size, className)}
        {...props}
      >
        {loading ? (
          <span className="inline-block h-4 w-4 rounded-full border-2 border-current border-r-transparent animate-spin" />
        ) : (
          leftIcon && <span className="shrink-0">{leftIcon}</span>
        )}
        {children}
      </button>
    );
  }
);

Button.displayName = 'Button';

export { Button, buttonClasses };
