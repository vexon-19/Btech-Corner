'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Check,
  Copy,
  Download,
  History,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import { ShreeBrandLogo } from '@/components/shree/ShreeBrandLogo';
import { ShreeMarkdown } from '@/components/shree/ShreeMarkdown';
import { getContextualSuggestedPrompts } from '@/lib/shree/page-context';
import { cn } from '@/lib/utils';
import type {
  ShreeChatMessage,
  ShreeConversationDetail,
  ShreeConversationSummary,
  ShreePageContext,
  ShreePublicConfig,
  ShreeResourceMatch,
  ShreeSuggestedAction,
} from '@/types/shree';

let clientTurnSeq = 0;

function createClientTurnIds(): {
  userMsgId: string;
  assistantMsgId: string;
  nowIso: string;
} {
  clientTurnSeq += 1;
  return {
    userMsgId: `u-${clientTurnSeq}`,
    assistantMsgId: `a-${clientTurnSeq}`,
    nowIso: new Date().toISOString(),
  };
}

interface ShreeChatPanelProps {
  config: ShreePublicConfig;
  mode: 'widget' | 'studio';
  pageContext?: ShreePageContext | null;
  isMaximized?: boolean;
  onToggleMaximize?: () => void;
  onMinimize?: () => void;
  onClose?: () => void;
  className?: string;
}

function ConfirmBookmarkActionButton({
  action,
}: {
  action: Extract<ShreeSuggestedAction, { kind: 'bookmark_resource' }>;
}) {
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'removed' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (status === 'saving') return;
    setStatus('saving');
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/resources/${encodeURIComponent(action.resourceId)}/bookmark`, {
        method: 'POST',
      });
      const json = (await res.json().catch(() => ({}))) as {
        bookmarked?: boolean;
        error?: string;
      };
      if (!res.ok) {
        setStatus('error');
        setErrorMsg(json.error || 'Could not update bookmark.');
        return;
      }
      setStatus(json.bookmarked ? 'saved' : 'removed');
    } catch {
      setStatus('error');
      setErrorMsg('Network error updating bookmark.');
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void handleConfirm()}
        disabled={status === 'saving'}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none',
          status === 'saved'
            ? 'border-[var(--shree-success-border)] bg-[var(--shree-success-bg)] text-[var(--shree-success-text)]'
            : 'border-[var(--shree-chip-border)] bg-[var(--shree-accent-soft-bg)] text-[var(--shree-accent-text)] hover:bg-[var(--shree-control-hover)]',
        )}
      >
        {status === 'saved' ? (
          <>
            <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Bookmarked in Library</span>
          </>
        ) : status === 'removed' ? (
          <>
            <Bookmark className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Removed from Bookmarks</span>
          </>
        ) : (
          <>
            <Bookmark className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{status === 'saving' ? 'Saving...' : action.label}</span>
          </>
        )}
      </button>
      {errorMsg && <span className="text-[10px] text-red-600 dark:text-red-400">{errorMsg}</span>}
    </div>
  );
}

function SuggestedActionsBar({
  actions,
  onNavigate,
}: {
  actions: ShreeSuggestedAction[];
  onNavigate?: () => void;
}) {
  if (!actions || actions.length === 0) return null;

  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 pt-1">
      {actions.map((act) =>
        act.kind === 'navigate' ? (
          <Link
            key={act.id}
            href={act.href}
            onClick={() => onNavigate?.()}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--shree-control-border)] bg-[var(--shree-control-bg)] px-2.5 py-1 text-[11px] font-medium text-[var(--shree-text-primary)] transition-colors hover:border-[var(--shree-send-bg)] hover:bg-[var(--shree-chip-hover)] hover:text-[var(--shree-accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shree-send-bg)] motion-reduce:transition-none"
          >
            <span>{act.label}</span>
            <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--shree-accent-text)]" aria-hidden="true" />
          </Link>
        ) : (
          <ConfirmBookmarkActionButton key={act.id} action={act} />
        ),
      )}
    </div>
  );
}

function ResourceMatchesList({ resources }: { resources: ShreeResourceMatch[] }) {
  if (!resources || resources.length === 0) return null;

  return (
    <div className="mt-3 space-y-2 border-t border-[var(--shree-divider)] pt-2.5">
      <p className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--shree-accent-text)]">
        <BookOpen className="h-3 w-3" aria-hidden="true" />
        <span>Verified BTech Corner Resources</span>
      </p>
      <div className="grid gap-2">
        {resources.map((res) => (
          <Link
            key={res.id}
            href={`/resources/${encodeURIComponent(res.id)}`}
            className="group flex items-center justify-between gap-2 rounded-xl border border-[var(--shree-chip-border)] bg-[var(--shree-body-bg)] px-3 py-2 text-xs transition-colors hover:border-[var(--shree-send-bg)] hover:bg-[var(--shree-chip-hover)] motion-reduce:transition-none"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold text-[var(--shree-text-primary)] group-hover:text-[var(--shree-accent-text)]">
                {res.title}
              </p>
              <p className="truncate text-[10px] text-[var(--shree-text-muted)]">
                {res.categoryName} · {res.subjectName} · {res.branchShortName} · {res.semesterLabel}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2 text-[10px] text-[var(--shree-text-secondary)]">
              <span className="inline-flex items-center gap-0.5">
                <Download className="h-2.5 w-2.5" aria-hidden="true" />
                {res.downloadCount}
              </span>
              <span className="inline-flex items-center gap-0.5">
                <ThumbsUp className="h-2.5 w-2.5" aria-hidden="true" />
                {res.helpfulCount}
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--shree-accent-text)]" aria-hidden="true" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function ShreeChatPanel({
  config,
  mode,
  pageContext = null,
  isMaximized = false,
  onToggleMaximize,
  onMinimize,
  onClose,
  className,
}: ShreeChatPanelProps) {
  const [messages, setMessages] = useState<ShreeChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [waitingFirstChunk, setWaitingFirstChunk] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{
    message: string;
    setupHint?: string;
  } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ShreeConversationSummary[]>([]);
  const [showAllPrompts, setShowAllPrompts] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const scrollToBottom = useCallback(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, waitingFirstChunk, scrollToBottom]);

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [input]);

  const loadHistory = useCallback(async () => {
    if (!config.isAuthenticated) return;
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch('/api/shree/history', { cache: 'no-store' });
      const json = (await res.json().catch(() => ({}))) as {
        conversations?: ShreeConversationSummary[];
        error?: string;
      };
      if (!res.ok) {
        setHistoryError(json.error || 'Could not load saved conversations.');
        return;
      }
      setConversations(json.conversations ?? []);
    } catch {
      setHistoryError('Network error while loading conversations.');
    } finally {
      setHistoryLoading(false);
    }
  }, [config.isAuthenticated]);

  const openConversation = async (id: string) => {
    setHistoryLoading(true);
    setHistoryError(null);
    try {
      const res = await fetch(`/api/shree/history?conversationId=${encodeURIComponent(id)}`, {
        cache: 'no-store',
      });
      const json = (await res.json().catch(() => ({}))) as {
        conversation?: ShreeConversationDetail;
        error?: string;
      };
      if (!res.ok || !json.conversation) {
        setHistoryError(json.error || 'Could not open this conversation.');
        return;
      }
      setConversationId(json.conversation.id);
      setMessages(json.conversation.messages);
      setErrorBanner(null);
      setHistoryOpen(false);
    } catch {
      setHistoryError('Network error while opening this conversation.');
    } finally {
      setHistoryLoading(false);
    }
  };

  const deleteConversation = async (id: string) => {
    setHistoryError(null);
    try {
      const res = await fetch(`/api/shree/history?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setHistoryError(json.error || 'Could not delete conversation.');
        return;
      }
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (conversationId === id) {
        setConversationId(null);
        setMessages([]);
      }
    } catch {
      setHistoryError('Network error while deleting conversation.');
    }
  };

  const clearAllHistory = async () => {
    setHistoryError(null);
    try {
      const res = await fetch('/api/shree/history?all=true', { method: 'DELETE' });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setHistoryError(json.error || 'Could not clear conversation history.');
        return;
      }
      setConversations([]);
      setConversationId(null);
      setMessages([]);
    } catch {
      setHistoryError('Network error while clearing conversation history.');
    }
  };

  const startNewChat = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setWaitingFirstChunk(false);
    setMessages([]);
    setConversationId(null);
    setErrorBanner(null);
    setHistoryError(null);
    setHistoryOpen(false);
    textareaRef.current?.focus();
  };

  const copyMessage = async (msgId: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(msgId);
      setTimeout(() => setCopiedMsgId(null), 1600);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const stopGenerating = () => {
    abortRef.current?.abort();
    setStreaming(false);
    setWaitingFirstChunk(false);
    setMessages((prev) =>
      prev.filter((m, idx) => !(idx === prev.length - 1 && m.role === 'assistant' && !m.content.trim())),
    );
  };

  const sendMessage = async (overrideText?: string, options?: { isRetry?: boolean }) => {
    const trimmed = (overrideText ?? input).trim();
    if (!trimmed || streaming) return;

    if (!config.isAuthenticated) {
      setErrorBanner({
        message: 'Please sign in to chat with SHREE AI and save your study history.',
      });
      return;
    }

    setErrorBanner(null);
    const { userMsgId, assistantMsgId, nowIso } = createClientTurnIds();
    const cleanedExisting = messages.filter((m) => m.content.trim().length > 0);
    const lastExisting = cleanedExisting[cleanedExisting.length - 1];
    const shouldReuseTrailingUser =
      Boolean(options?.isRetry) &&
      lastExisting?.role === 'user' &&
      lastExisting.content.trim() === trimmed;

    const nextHistory: ShreeChatMessage[] = shouldReuseTrailingUser
      ? cleanedExisting
      : [...cleanedExisting, { id: userMsgId, role: 'user', content: trimmed, createdAt: nowIso }];

    setMessages([
      ...nextHistory,
      {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        matchedResources: [],
        actions: [],
        createdAt: nowIso,
      },
    ]);
    if (!overrideText && !options?.isRetry) setInput('');
    setStreaming(true);
    setWaitingFirstChunk(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const apiTurns = nextHistory.slice(-24).map((m) => ({
        role: m.role,
        content: m.content,
      }));

      const res = await fetch('/api/shree/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          conversationId,
          ...(pageContext ? { pageContext } : {}),
          messages: apiTurns,
        }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('text/event-stream')) {
        const json = (await res.json().catch(() => ({}))) as {
          error?: string;
          setupHint?: string;
        };
        setMessages((prev) => prev.filter((m) => m.id !== assistantMsgId));
        setErrorBanner({
          message: json.error || 'SHREE could not respond right now.',
          setupHint: json.setupHint,
        });
        setStreaming(false);
        setWaitingFirstChunk(false);
        return;
      }

      if (!res.body) {
        throw new Error('Missing SSE stream body');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\n\n/);
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          const eventLine = frame.split('\n').find((l) => l.startsWith('event: '));
          const dataLine = frame.split('\n').find((l) => l.startsWith('data: '));
          if (!dataLine) continue;

          const eventName = eventLine ? eventLine.slice(7).trim() : 'message';
          let payload: Record<string, unknown> = {};
          try {
            payload = JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (eventName === 'meta') {
            if (typeof payload.conversationId === 'string') {
              setConversationId(payload.conversationId);
            }
          } else if (eventName === 'resources') {
            const resources = Array.isArray(payload.resources)
              ? (payload.resources as ShreeResourceMatch[])
              : [];
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantMsgId ? { ...m, matchedResources: resources } : m,
              ),
            );
          } else if (eventName === 'actions') {
            const actions = Array.isArray(payload.actions)
              ? (payload.actions as ShreeSuggestedAction[])
              : [];
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, actions } : m)),
            );
          } else if (eventName === 'delta') {
            const textChunk = typeof payload.text === 'string' ? payload.text : '';
            if (textChunk) {
              setWaitingFirstChunk(false);
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, content: m.content + textChunk } : m,
                ),
              );
            }
          } else if (eventName === 'error') {
            const msg =
              typeof payload.error === 'string'
                ? payload.error
                : 'SHREE encountered an AI provider error.';
            setErrorBanner({ message: msg });
            setMessages((prev) =>
              prev.filter((m) => m.id !== assistantMsgId || m.content.trim().length > 0),
            );
          }
        }
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        setErrorBanner({
          message: 'Network error communicating with SHREE AI. Check your connection and retry.',
        });
        setMessages((prev) =>
          prev.filter((m) => m.id !== assistantMsgId || m.content.trim().length > 0),
        );
      }
    } finally {
      setStreaming(false);
      setWaitingFirstChunk(false);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  };

  const statusLabel = !config.enabled
    ? 'Paused'
    : !config.aiConfigured
      ? 'Setup Needed'
      : 'Online';

  const statusDotClass = !config.enabled
    ? 'bg-amber-500'
    : !config.aiConfigured
      ? 'bg-amber-500'
      : 'bg-emerald-500';

  const activeSuggestedPrompts = getContextualSuggestedPrompts(
    pageContext,
    config.suggestedPrompts,
  );

  const lastUserMessageText =
    [...messages].reverse().find((m) => m.role === 'user')?.content ?? '';

  return (
    <div
      className={cn(
        'shree-matte-window flex min-h-0 flex-col overflow-hidden rounded-2xl',
        mode === 'studio'
          ? 'h-[min(640px,calc(100dvh-8.5rem))] min-h-[420px] max-h-[820px] w-full sm:h-[calc(100dvh-12rem)] sm:min-h-[540px]'
          : 'h-full w-full',
        className,
      )}
    >
      {/* Header Bar — strict CSS Grid prevents brand vs action button collision at any width */}
      <div className="shree-matte-header grid shrink-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 px-2.5 py-2.5 sm:gap-2 sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <ShreeBrandLogo size="sm" className="shrink-0" />
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--shree-control-border)] bg-[var(--shree-control-bg)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--shree-text-secondary)]">
            <span className={cn('h-1.5 w-1.5 rounded-full', statusDotClass)} aria-hidden="true" />
            <span className="hidden min-[360px]:inline">{statusLabel}</span>
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
          {config.isAuthenticated && (
            <button
              type="button"
              onClick={() => {
                const next = !historyOpen;
                setHistoryOpen(next);
                if (next) void loadHistory();
              }}
              title="Saved conversations"
              aria-label="Toggle saved conversations"
              className={cn(
                'inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none sm:px-2.5',
                historyOpen
                  ? 'border border-[var(--shree-send-bg)] bg-[var(--shree-accent-soft-bg)] text-[var(--shree-accent-text)]'
                  : 'shree-matte-pill text-[var(--shree-text-secondary)] hover:text-[var(--shree-text-primary)]',
              )}
            >
              <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">History</span>
            </button>
          )}

          <button
            type="button"
            onClick={startNewChat}
            title="Start New Chat"
            aria-label="Start New Chat"
            className="shree-matte-pill inline-flex h-8 shrink-0 items-center justify-center gap-1 rounded-full px-2 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none sm:px-2.5"
          >
            <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">New Chat</span>
          </button>

          {mode === 'widget' && (
            <div className="flex shrink-0 items-center gap-1 border-l border-[var(--shree-divider)] pl-1 sm:gap-1.5 sm:pl-1.5">
              {onMinimize && (
                <button
                  type="button"
                  onClick={onMinimize}
                  title="Minimize"
                  aria-label="Minimize SHREE AI"
                  className="shree-matte-pill inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}

              {onToggleMaximize && (
                <button
                  type="button"
                  onClick={onToggleMaximize}
                  title={isMaximized ? 'Restore size' : 'Maximize'}
                  aria-label={isMaximized ? 'Restore chat size' : 'Maximize chat window'}
                  className="shree-matte-pill hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] motion-reduce:transition-none sm:inline-flex"
                >
                  {isMaximized ? (
                    <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              )}

              {onClose && (
                <button
                  type="button"
                  onClick={onClose}
                  title="Close"
                  aria-label="Close SHREE AI"
                  className="shree-matte-pill inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--shree-text-secondary)] transition-colors hover:border-[var(--shree-error-border)] hover:bg-[var(--shree-error-bg)] hover:text-[var(--shree-error-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500 motion-reduce:transition-none"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Chat Body — solid opaque background, min-h-0 flex-1 prevents composer overlap */}
      <div className="shree-matte-body relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-5">
        {historyOpen ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--shree-accent-text)]">
                Your Saved Conversations
              </p>
              {conversations.length > 0 && (
                <button
                  type="button"
                  onClick={() => void clearAllHistory()}
                  className="text-[11px] font-medium text-[var(--shree-error-text)] hover:underline"
                >
                  Clear All
                </button>
              )}
            </div>

            {historyError && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--shree-error-border)] bg-[var(--shree-error-bg)] px-3 py-2 text-xs text-[var(--shree-error-text)]"
              >
                {historyError}
              </div>
            )}

            {historyLoading ? (
              <div className="space-y-2">
                {[1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-12 w-full animate-pulse rounded-xl border border-[var(--shree-divider)] bg-[var(--shree-control-bg)]"
                  />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="rounded-2xl border border-[var(--shree-chip-border)] bg-[var(--shree-chip-bg)] p-6 text-center text-xs text-[var(--shree-text-secondary)]">
                No saved conversations yet. Start chatting with SHREE to save your private study history automatically.
              </div>
            ) : (
              <div className="space-y-2">
                {conversations.map((conv) => (
                  <div
                    key={conv.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border p-3 text-xs transition-colors motion-reduce:transition-none',
                      conversationId === conv.id
                        ? 'border-[var(--shree-send-bg)] bg-[var(--shree-accent-soft-bg)]'
                        : 'border-[var(--shree-chip-border)] bg-[var(--shree-chip-bg)] hover:border-[var(--shree-send-bg)]',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => void openConversation(conv.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate font-semibold text-[var(--shree-text-primary)]">
                        {conv.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--shree-text-muted)]">
                        {new Date(conv.updatedAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteConversation(conv.id)}
                      aria-label={`Delete conversation ${conv.title}`}
                      className="shrink-0 rounded-lg p-1.5 text-[var(--shree-text-muted)] hover:bg-[var(--shree-error-bg)] hover:text-[var(--shree-error-text)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : messages.length === 0 ? (
          /* Welcome Screen — solid opaque surface, scrolls safely on short viewports */
          <div className="flex min-h-full flex-col justify-between gap-5 py-1">
            <div className="my-auto flex w-full flex-col items-center text-center">
              <div className="mb-3 flex justify-center">
                <ShreeBrandLogo size="lg" showTagline />
              </div>

              {config.userSummary && (
                <span className="mb-3 inline-flex max-w-full items-center gap-1.5 rounded-full border border-[var(--shree-chip-border)] bg-[var(--shree-accent-soft-bg)] px-3 py-1 font-mono text-[10px] font-medium text-[var(--shree-accent-text)]">
                  <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    {config.userSummary.firstName} · {config.userSummary.branchShortName} ·{' '}
                    {config.userSummary.semesterLabel}
                  </span>
                </span>
              )}

              <p className="max-w-sm whitespace-pre-line text-sm leading-relaxed font-medium text-[var(--shree-text-primary)]">
                {config.welcomeMessage}
              </p>

              {!config.aiConfigured && (
                <div className="mt-4 w-full max-w-md rounded-2xl border border-[var(--shree-warn-border)] bg-[var(--shree-warn-bg)] p-3.5 text-left text-xs text-[var(--shree-warn-text)]">
                  <p className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>AI Provider Setup Required</span>
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed">
                    Add <code className="font-mono font-semibold">GEMINI_API_KEY</code> in{' '}
                    <code className="font-mono">.env.local</code> on the server to activate live SHREE responses.
                  </p>
                </div>
              )}

              {!config.enabled && (
                <div className="mt-4 w-full max-w-md rounded-2xl border border-[var(--shree-warn-border)] bg-[var(--shree-warn-bg)] p-3.5 text-xs text-[var(--shree-warn-text)]">
                  SHREE AI is currently paused by platform administrators.
                </div>
              )}

              {/* Suggested Prompts — show max 3 initially with More Suggestions toggle */}
              <div className="mt-4 w-full max-w-lg space-y-2">
                <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2">
                  {(showAllPrompts
                    ? activeSuggestedPrompts
                    : activeSuggestedPrompts.slice(0, 3)
                  ).map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={!config.enabled || !config.isAuthenticated}
                      onClick={() => void sendMessage(prompt)}
                      className="flex min-h-[42px] w-full items-center justify-start gap-2 rounded-xl border border-[var(--shree-chip-border)] bg-[var(--shree-chip-bg)] px-3 py-2 text-left text-xs font-medium leading-snug text-[var(--shree-text-primary)] shadow-2xs transition-colors hover:border-[var(--shree-send-bg)] hover:bg-[var(--shree-chip-hover)] hover:text-[var(--shree-accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shree-send-bg)] disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
                    >
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--shree-send-bg)]" aria-hidden="true" />
                      <span className="line-clamp-2">{prompt}</span>
                    </button>
                  ))}
                </div>
                {activeSuggestedPrompts.length > 3 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPrompts((v) => !v)}
                    className="inline-flex h-8 items-center justify-center rounded-full border border-[var(--shree-control-border)] bg-[var(--shree-control-bg)] px-3.5 text-[11px] font-semibold text-[var(--shree-accent-text)] hover:border-[var(--shree-send-bg)]"
                  >
                    {showAllPrompts
                      ? 'Show Less'
                      : `More Suggestions (${activeSuggestedPrompts.length - 3})`}
                  </button>
                )}
              </div>
            </div>

            {!config.isAuthenticated && (
              <p className="shrink-0 text-center text-[11px] text-[var(--shree-text-muted)]">
                <Link
                  href={`/login?next=${encodeURIComponent(pageContext?.pathname || '/ai-assistant')}`}
                  className="font-semibold text-[var(--shree-accent-text)] hover:underline"
                >
                  Sign in
                </Link>{' '}
                to chat with SHREE AI, save private history, and personalize semester notes.
              </p>
            )}
          </div>
        ) : (
          /* Active Message Thread */
          <div className="space-y-4">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex w-full min-w-0 items-start gap-2.5',
                    isUser ? 'justify-end' : 'justify-start',
                  )}
                >
                  {!isUser && (
                    <div className="mt-1 shrink-0">
                      <ShreeBrandLogo iconOnly size="sm" />
                    </div>
                  )}

                  <div
                    className={cn(
                      'min-w-0 overflow-hidden rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3',
                      isUser
                        ? 'shree-matte-bubble-user max-w-[84%] rounded-tr-sm'
                        : 'shree-matte-bubble-assistant max-w-[calc(100%-2.5rem)] rounded-tl-sm sm:max-w-[85%]',
                    )}
                  >
                    {isUser ? (
                      <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                        {msg.content}
                      </p>
                    ) : msg.content ? (
                      <div className="min-w-0 max-w-full space-y-2">
                        <ShreeMarkdown content={msg.content} />
                        <ResourceMatchesList resources={msg.matchedResources ?? []} />
                        <SuggestedActionsBar
                          actions={msg.actions ?? []}
                          onNavigate={mode === 'widget' ? onMinimize : undefined}
                        />
                        <div className="flex items-center justify-end border-t border-[var(--shree-divider)] pt-2">
                          <button
                            type="button"
                            onClick={() => void copyMessage(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--shree-control-border)] bg-[var(--shree-control-bg)] px-2.5 py-1 text-[10px] font-medium text-[var(--shree-text-secondary)] transition-colors hover:border-[var(--shree-send-bg)] hover:bg-[var(--shree-control-hover)] hover:text-[var(--shree-text-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--shree-send-bg)] motion-reduce:transition-none"
                          >
                            {copiedMsgId === msg.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span>Copy Response</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Typing Indicator */
                      <div className="flex items-center gap-1.5 py-1.5" aria-label="SHREE is typing">
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--shree-send-bg)] [animation-delay:-0.25s] motion-reduce:animate-none" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--shree-send-bg)] [animation-delay:-0.12s] motion-reduce:animate-none" />
                        <span className="h-2 w-2 animate-bounce rounded-full bg-[var(--shree-send-bg)] motion-reduce:animate-none" />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {errorBanner && (
              <div
                role="alert"
                className="animate-error-shake rounded-2xl border border-[var(--shree-error-border)] bg-[var(--shree-error-bg)] p-3.5 text-xs text-[var(--shree-error-text)]"
              >
                <p className="font-semibold">{errorBanner.message}</p>
                {errorBanner.setupHint && (
                  <p className="mt-1 text-[11px]">{errorBanner.setupHint}</p>
                )}
                {lastUserMessageText && config.enabled && config.isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => void sendMessage(lastUserMessageText, { isRetry: true })}
                    className="mt-2 inline-flex items-center gap-1 rounded-full border border-[var(--shree-error-border)] bg-[var(--shree-window-bg)] px-2.5 py-1 text-[11px] font-medium hover:bg-[var(--shree-control-hover)]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry question</span>
                  </button>
                )}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>
        )}
      </div>

      {/* Fixed Bottom Input Bar — strictly shrink-0, zero overlap with scrollable body */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendMessage();
        }}
        className="shree-matte-footer shrink-0 px-3 pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-3"
      >
        <div className="shree-matte-input flex items-end gap-2.5 rounded-2xl p-2">
          <textarea
            ref={textareaRef}
            rows={1}
            maxLength={4000}
            value={input}
            disabled={!config.enabled || !config.isAuthenticated}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              !config.enabled
                ? 'SHREE AI is currently paused'
                : !config.isAuthenticated
                  ? 'Sign in to chat with SHREE AI'
                  : 'Ask SHREE in English or Hinglish... (Enter to send)'
            }
            aria-label="Message SHREE AI"
            className="min-h-[24px] max-h-32 w-full min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1 text-[16px] leading-relaxed text-[var(--shree-text-primary)] placeholder:text-[var(--shree-text-muted)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60 sm:text-[13px]"
          />

          <div className="flex shrink-0 items-center">
            {streaming ? (
              <button
                type="button"
                onClick={stopGenerating}
                title="Stop generating"
                aria-label="Stop response"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--shree-error-border)] bg-[var(--shree-error-bg)] text-[var(--shree-error-text)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
              >
                <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!config.enabled || !config.isAuthenticated || !input.trim()}
                title="Send message"
                aria-label="Send message"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--shree-send-bg)] text-[var(--shree-send-fg)] shadow-xs transition-all hover:bg-[var(--shree-send-hover)] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-[var(--shree-send-bg)] motion-reduce:transition-none"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 px-1 text-[10px] text-[var(--shree-text-muted)]">
          <span>AI assistant · Double-check critical formulas</span>
          <span className="hidden sm:inline">Shift + Enter for newline</span>
        </div>
      </form>
    </div>
  );
}
