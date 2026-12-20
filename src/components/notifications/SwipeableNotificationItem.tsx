'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { Trash2, X } from 'lucide-react';
import {
  formatNotificationRelativeTime,
  getNotificationIcon,
  type NotificationVisualItem,
} from '@/lib/notification-events';
import { cn } from '@/lib/utils';

interface SwipeableNotificationItemProps {
  item: NotificationVisualItem;
  compact?: boolean;
  onDismiss: (item: NotificationVisualItem) => void;
  onOpen?: (item: NotificationVisualItem) => void;
}

export function SwipeableNotificationItem({
  item,
  compact = false,
  onDismiss,
  onOpen,
}: SwipeableNotificationItemProps) {
  const prefersReduced = useReducedMotion();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);

  const dragStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    startY: number;
    axis: 'none' | 'x' | 'y';
    moved: boolean;
    lastOffsetX: number;
  }>({ pointerId: null, startX: 0, startY: 0, axis: 'none', moved: false, lastOffsetX: 0 });

  const { Icon, tone } = getNotificationIcon(item.title, item.linkHref);
  const relTime = formatNotificationRelativeTime(item.createdAt);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only primary mouse button or touch/pen; skip direct button clicks
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if ((e.target as HTMLElement)?.closest('[data-dismiss-btn="true"]')) return;

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      axis: 'none',
      moved: false,
      lastOffsetX: 0,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (st.pointerId !== e.pointerId) return;

    const dx = e.clientX - st.startX;
    const dy = e.clientY - st.startY;

    if (st.axis === 'none') {
      if (Math.abs(dy) > 8 && Math.abs(dy) >= Math.abs(dx)) {
        // User is scrolling vertically — never interfere
        st.axis = 'y';
        return;
      }
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) + 2) {
        st.axis = 'x';
        st.moved = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Ignore if browser rejects capture
        }
      } else {
        return;
      }
    }

    if (st.axis === 'x') {
      // Allow sliding left (negative) freely, slight resistance right (positive capped at +16)
      const next = dx < 0 ? Math.max(dx, -260) : Math.min(dx * 0.25, 16);
      st.lastOffsetX = next;
      setOffsetX(next);
    }
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (st.pointerId !== e.pointerId) return;

    const width = containerRef.current?.offsetWidth ?? 280;
    const threshold = Math.min(110, Math.max(76, width * 0.32));
    const shouldDismiss = st.axis === 'x' && st.lastOffsetX <= -threshold;

    dragStateRef.current = {
      pointerId: null,
      startX: 0,
      startY: 0,
      axis: 'none',
      moved: st.moved,
      lastOffsetX: 0,
    };
    setDragging(false);

    if (shouldDismiss) {
      onDismiss(item);
    } else {
      setOffsetX(0);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      e.preventDefault();
      onDismiss(item);
    }
  };

  const revealOpacity = Math.min(1, Math.max(0, Math.abs(offsetX) / 68));

  return (
    <motion.div
      ref={containerRef}
      layout={!prefersReduced}
      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={
        prefersReduced
          ? { opacity: 0 }
          : { opacity: 0, x: -64, height: 0, marginTop: 0, marginBottom: 0 }
      }
      transition={{ duration: prefersReduced ? 0.1 : 0.22, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'group relative overflow-hidden',
        compact ? '' : 'rounded-[var(--glass-radius)]',
      )}
    >
      {/* Revealed swipe background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 flex items-center justify-end bg-red-500/90 px-5 text-white transition-opacity duration-150 dark:bg-red-600/85"
        style={{ opacity: offsetX < -4 ? Math.max(0.25, revealOpacity) : 0 }}
      >
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold tracking-wider uppercase">
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear</span>
        </span>
      </div>

      {/* Sliding foreground card */}
      <div
        role="listitem"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          transform: `translate3d(${offsetX}px, 0, 0)`,
          transition: dragging
            ? 'none'
            : prefersReduced
              ? 'opacity 0.12s ease'
              : 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
          touchAction: 'pan-y',
        }}
        className={cn(
          'relative flex select-none items-start gap-3 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--accent)]',
          compact
            ? cn(
                'bg-[var(--glass-fallback-strong)]/95 px-4 py-3 text-xs backdrop-blur-sm transition-colors hover:bg-[var(--glass-surface-subtle)]',
                !item.isRead && 'bg-[var(--accent-soft)]/35',
              )
            : cn(
                'liquid-card p-4 transition-colors hover:border-[var(--accent-border)]',
                !item.isRead && 'border-[var(--accent-border)] bg-[var(--accent-soft)]/30',
              ),
        )}
      >
        <span
          className={cn(
            'mt-0.5 flex shrink-0 items-center justify-center rounded-xl border',
            compact ? 'h-7 w-7' : 'h-9 w-9',
            tone,
          )}
          aria-hidden="true"
        >
          <Icon className={compact ? 'h-3.5 w-3.5' : 'h-4 w-4'} />
        </span>

        <Link
          href={item.linkHref || '/notifications'}
          draggable={false}
          onClick={(e) => {
            if (dragStateRef.current.moved) {
              e.preventDefault();
              dragStateRef.current.moved = false;
              return;
            }
            onOpen?.(item);
          }}
          className="min-w-0 flex-1"
        >
          <div className="flex items-start justify-between gap-2">
            <p
              className={cn(
                'font-semibold text-[var(--text-primary)]',
                compact ? 'line-clamp-1 text-xs' : 'text-sm',
              )}
            >
              {item.title}
            </p>
            {!item.isRead && (
              <span
                className="mt-1 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]"
                aria-label="Unread"
              />
            )}
          </div>
          <p
            className={cn(
              'mt-0.5 text-[var(--text-secondary)]',
              compact ? 'line-clamp-2 text-[11px]' : 'text-xs leading-relaxed',
            )}
          >
            {item.body}
          </p>
          {relTime && (
            <p className="mt-1 font-mono text-[10px] text-[var(--text-muted)]">{relTime}</p>
          )}
        </Link>

        {/* Accessible desktop / keyboard clear button */}
        <button
          type="button"
          data-dismiss-btn="true"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDismiss(item);
          }}
          aria-label={`Clear notification: ${item.title}`}
          title="Clear notification"
          className={cn(
            'shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-full border border-transparent text-[var(--text-muted)] transition-all hover:border-red-500/35 hover:bg-red-500/12 hover:text-red-600 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 dark:hover:text-red-300',
            compact
              ? 'opacity-80 sm:opacity-60 sm:group-hover:opacity-100'
              : 'opacity-90 sm:opacity-65 sm:group-hover:opacity-100',
          )}
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
}
