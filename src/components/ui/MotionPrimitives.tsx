'use client';

import React, { useEffect, useRef, useState } from 'react';
import { animate, motion, useInView, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

export const EDITORIAL_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
export const POP_SPRING = { type: 'spring' as const, stiffness: 420, damping: 28 };

interface RevealTextProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
  as?: 'div' | 'h1' | 'h2' | 'h3' | 'p' | 'span';
}

export function RevealText({
  children,
  className,
  delay = 0,
  immediate = false,
  as = 'div',
}: RevealTextProps) {
  const prefersReduced = useReducedMotion();
  const Tag = as;

  if (prefersReduced) {
    return <Tag className={className}>{children}</Tag>;
  }

  return (
    <div className="overflow-hidden">
      <motion.div
        initial={{ y: '65%', opacity: 0 }}
        animate={immediate ? { y: '0%', opacity: 1 } : undefined}
        whileInView={immediate ? undefined : { y: '0%', opacity: 1 }}
        viewport={immediate ? undefined : { once: true, amount: 0.2 }}
        transition={{ duration: 0.52, delay, ease: EDITORIAL_EASE }}
      >
        <Tag className={className}>{children}</Tag>
      </motion.div>
    </div>
  );
}

interface FadeUpSectionProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
}

export function FadeUp({
  children,
  className,
  delay = 0,
  immediate = false,
}: FadeUpSectionProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      animate={immediate ? { opacity: 1, y: 0 } : undefined}
      whileInView={immediate ? undefined : { opacity: 1, y: 0 }}
      viewport={immediate ? undefined : { once: true, amount: 0.14 }}
      transition={{ duration: 0.5, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface PopInProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  immediate?: boolean;
  scale?: number;
}

export function PopIn({
  children,
  className,
  delay = 0,
  immediate = false,
  scale = 0.95,
}: PopInProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, scale, y: 10 }}
      animate={immediate ? { opacity: 1, scale: 1, y: 0 } : undefined}
      whileInView={immediate ? undefined : { opacity: 1, scale: 1, y: 0 }}
      viewport={immediate ? undefined : { once: true, amount: 0.15 }}
      transition={{ duration: 0.42, delay, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function PopBadge({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <span className={className}>{children}</span>;
  }

  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ ...POP_SPRING, delay }}
      className={cn('inline-flex items-center', className)}
    >
      {children}
    </motion.span>
  );
}

interface StaggerGridProps {
  children: React.ReactNode;
  className?: string;
  staggerDelay?: number;
  immediate?: boolean;
}

export function StaggerContainer({
  children,
  className,
  staggerDelay = 0.06,
  immediate = false,
}: StaggerGridProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial="hidden"
      animate={immediate ? 'visible' : undefined}
      whileInView={immediate ? undefined : 'visible'}
      viewport={immediate ? undefined : { once: true, amount: 0.08 }}
      variants={{
        hidden: {},
        visible: {
          transition: {
            staggerChildren: staggerDelay,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 16, scale: 0.96 },
        visible: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { duration: 0.44, ease: EDITORIAL_EASE },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  className?: string;
}

export function AnimatedCounter({ value, suffix = '', className }: AnimatedCounterProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.35 });
  const prefersReduced = useReducedMotion();
  const [animatedValue, setAnimatedValue] = useState<number>(0);

  useEffect(() => {
    if (!isInView || prefersReduced || value === 0) {
      return;
    }

    const controls = animate(0, value, {
      duration: 1.0,
      ease: EDITORIAL_EASE,
      onUpdate: (latest) => {
        setAnimatedValue(Math.round(latest));
      },
    });

    return () => controls.stop();
  }, [isInView, value, prefersReduced]);

  const shownValue = prefersReduced || value === 0 ? value : animatedValue;

  if (prefersReduced) {
    return (
      <span ref={ref} className={cn('tabular-nums', className)}>
        {shownValue.toLocaleString()}
        {suffix}
      </span>
    );
  }

  return (
    <motion.span
      ref={ref}
      initial={{ opacity: 0.65, scale: 0.94 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={{ once: true, amount: 0.35 }}
      transition={{ duration: 0.42, ease: EDITORIAL_EASE }}
      className={cn('inline-block origin-left tabular-nums', className)}
    >
      {shownValue.toLocaleString()}
      {suffix}
    </motion.span>
  );
}

export function PageTransition({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface EditorialFrameProps {
  children: React.ReactNode;
  className?: string;
}

export function EditorialFrame({ children, className }: EditorialFrameProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, clipPath: 'inset(6% 0% 0% 0%)' }}
      whileInView={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
      viewport={{ once: true, amount: 0.18 }}
      transition={{ duration: 0.85, ease: EDITORIAL_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

interface LiquidFloatProps {
  children: React.ReactNode;
  className?: string;
  duration?: number;
  offsetY?: number;
}

export function LiquidFloat({
  children,
  className,
  duration = 6,
  offsetY = 8,
}: LiquidFloatProps) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      animate={{ y: [0, -offsetY, 0] }}
      transition={{ duration, repeat: Infinity, ease: 'easeInOut' }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
