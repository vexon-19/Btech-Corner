import React from 'react';
import { cn } from '@/lib/utils';

export type GlassTone = 'subtle' | 'default' | 'strong';

interface GlassContainerProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'aside' | 'header' | 'nav';
  tone?: GlassTone;
}

export function GlassPanel({
  as: Component = 'div',
  tone = 'default',
  className,
  ...props
}: GlassContainerProps) {
  const toneClass =
    tone === 'strong'
      ? 'liquid-panel-strong'
      : tone === 'subtle'
        ? 'rounded-3xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] shadow-[var(--glass-highlight)]'
        : 'liquid-panel';

  return <Component className={cn(toneClass, className)} {...props} />;
}

interface GlassCardProps extends GlassContainerProps {
  hoverLift?: boolean;
}

export function GlassCard({
  as: Component = 'div',
  tone = 'default',
  hoverLift = true,
  className,
  ...props
}: GlassCardProps) {
  const baseClass = tone === 'strong' ? 'liquid-panel-strong' : 'liquid-card';

  return (
    <Component
      className={cn(baseClass, hoverLift && 'liquid-card-hover', className)}
      {...props}
    />
  );
}

interface GlassNavbarProps extends React.HTMLAttributes<HTMLDivElement> {
  scrolled?: boolean;
}

export function GlassNavbar({ scrolled = false, className, ...props }: GlassNavbarProps) {
  return (
    <div
      className={cn(
        'liquid-navbar transition-all duration-300',
        scrolled && 'liquid-navbar--scrolled',
        className,
      )}
      {...props}
    />
  );
}
