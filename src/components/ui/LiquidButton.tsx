import React from 'react';
import Link, { type LinkProps } from 'next/link';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export type LiquidButtonVariant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'icon'
  | 'destructive'
  | 'pill';

export type LiquidButtonSize = 'sm' | 'md' | 'lg';

interface LiquidVariantOptions {
  variant?: LiquidButtonVariant;
  size?: LiquidButtonSize;
  active?: boolean;
  className?: string;
}

const VARIANT_CLASSES: Record<LiquidButtonVariant, string> = {
  primary:
    'rounded-xl border border-white/25 bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-secondary)_100%)] text-[var(--accent-foreground)] shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),0_12px_28px_-10px_var(--accent-border)] hover:-translate-y-0.5 hover:brightness-105 hover:shadow-[inset_0_1px_1px_rgba(255,255,255,0.6),0_18px_38px_-8px_var(--accent-glow)] active:translate-y-0 active:scale-[0.965]',
  secondary:
    'rounded-xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] backdrop-blur-xl text-[var(--text-primary)] shadow-[var(--glass-highlight),var(--glass-shadow)] hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:text-[var(--accent)] hover:shadow-[var(--glass-highlight),var(--glass-shadow-hover)] active:translate-y-0 active:scale-[0.965]',
  ghost:
    'rounded-xl border border-transparent bg-transparent text-[var(--text-primary)] hover:-translate-y-0.5 hover:bg-[var(--glass-surface-subtle)] hover:backdrop-blur-md hover:text-[var(--accent)] active:translate-y-0 active:scale-[0.97]',
  icon:
    'rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] backdrop-blur-xl text-[var(--text-primary)] shadow-[var(--glass-highlight),var(--glass-shadow)] hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:text-[var(--accent)] hover:shadow-[var(--glass-highlight),var(--glass-shadow-hover)] active:scale-90 [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:scale-110 hover:[&_svg]:rotate-6',
  destructive:
    'rounded-xl border border-red-500/30 bg-red-500/12 backdrop-blur-md text-red-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] hover:-translate-y-0.5 hover:bg-red-500/20 hover:border-red-500/45 active:translate-y-0 active:scale-[0.965] dark:text-red-400',
  pill:
    'rounded-full border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] backdrop-blur-xl text-[var(--text-primary)] shadow-[var(--glass-highlight),0_8px_20px_-10px_rgba(16,27,53,0.12)] hover:-translate-y-0.5 hover:border-[var(--accent-border)] hover:text-[var(--accent)] hover:shadow-[var(--glass-highlight),var(--glass-shadow-hover)] active:translate-y-0 active:scale-[0.965]',
};

const SIZE_CLASSES: Record<LiquidButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs',
  md: 'h-11 px-5 text-xs sm:text-[13px]',
  lg: 'h-12 px-7 text-sm',
};

const ICON_SIZE_CLASSES: Record<LiquidButtonSize, string> = {
  sm: 'h-9 w-9 p-0',
  md: 'h-10 w-10 p-0',
  lg: 'h-12 w-12 p-0',
};

export function liquidButtonClasses({
  variant = 'primary',
  size = 'md',
  active = false,
  className,
}: LiquidVariantOptions): string {
  const sizeClass = variant === 'icon' ? ICON_SIZE_CLASSES[size] : SIZE_CLASSES[size];
  const activePillClass =
    variant === 'pill' && active
      ? 'border-[var(--accent)] bg-[linear-gradient(135deg,var(--accent)_0%,var(--accent-secondary)_100%)] text-[var(--accent-foreground)] hover:text-[var(--accent-foreground)]'
      : '';

  return cn(
    'inline-flex items-center justify-center gap-2 font-semibold tracking-wide transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] select-none will-change-transform motion-reduce:transform-none motion-reduce:transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-55',
    VARIANT_CLASSES[variant],
    sizeClass,
    activePillClass,
    className,
  );
}

interface LiquidButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: LiquidButtonVariant;
  size?: LiquidButtonSize;
  active?: boolean;
  loading?: boolean;
}

export function LiquidButton({
  variant = 'primary',
  size = 'md',
  active = false,
  loading = false,
  disabled,
  className,
  type = 'button',
  children,
  ...props
}: LiquidButtonProps) {
  return (
    <button
      type={type}
      disabled={Boolean(disabled || loading)}
      aria-busy={loading || undefined}
      className={liquidButtonClasses({ variant, size, active, className })}
      {...props}
    >
      {loading && <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />}
      {children}
    </button>
  );
}

interface LiquidLinkButtonProps extends LinkProps {
  children: React.ReactNode;
  variant?: LiquidButtonVariant;
  size?: LiquidButtonSize;
  active?: boolean;
  className?: string;
  target?: string;
  rel?: string;
  title?: string;
  'aria-label'?: string;
}

export function LiquidLinkButton({
  variant = 'primary',
  size = 'md',
  active = false,
  className,
  children,
  ...props
}: LiquidLinkButtonProps) {
  return (
    <Link
      className={liquidButtonClasses({ variant, size, active, className })}
      {...props}
    >
      {children}
    </Link>
  );
}
