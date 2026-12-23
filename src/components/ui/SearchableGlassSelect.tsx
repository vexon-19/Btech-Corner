'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
  badge?: string;
  searchText?: string;
}

interface SearchableGlassSelectProps {
  id?: string;
  label: string;
  placeholder: string;
  searchPlaceholder?: string;
  options: SearchableOption[];
  value: string;
  onChange: (value: string, option: SearchableOption | null) => void;
  disabled?: boolean;
  disabledHint?: string;
  loading?: boolean;
  loadingText?: string;
  emptyText?: string;
  error?: string;
  icon?: React.ReactNode;
  allowClear?: boolean;
  helperText?: string;
  footerAction?: {
    label: string;
    description?: string;
    onClick: () => void;
  };
  rightMeta?: React.ReactNode;
  maxVisibleOptions?: number;
}

export function SearchableGlassSelect({
  id,
  label,
  placeholder,
  searchPlaceholder = 'Type to search...',
  options,
  value,
  onChange,
  disabled = false,
  disabledHint,
  loading = false,
  loadingText = 'Loading options...',
  emptyText = 'No matching options found.',
  error,
  icon,
  allowClear = true,
  helperText,
  footerAction,
  rightMeta,
  maxVisibleOptions = 120,
}: SearchableGlassSelectProps) {
  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIndex, setHighlightIndex] = useState(0);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.value === value) ?? null,
    [options, value],
  );

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matched = !q
      ? options
      : options.filter((opt) => {
          const hay =
            opt.searchText ??
            `${opt.label} ${opt.sublabel ?? ''} ${opt.badge ?? ''}`;
          return hay.toLowerCase().includes(q);
        });
    return matched.slice(0, maxVisibleOptions);
  }, [maxVisibleOptions, options, query]);

  const totalMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.length;
    return options.filter((opt) => {
      const hay =
        opt.searchText ?? `${opt.label} ${opt.sublabel ?? ''} ${opt.badge ?? ''}`;
      return hay.toLowerCase().includes(q);
    }).length;
  }, [options, query]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  const handleToggle = () => {
    if (disabled) return;
    setOpen((prev) => {
      const next = !prev;
      if (next) {
        setQuery('');
        setHighlightIndex(0);
      }
      return next;
    });
  };

  const handleSelect = (opt: SearchableOption) => {
    onChange(opt.value, opt);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return;
    if (!open) {
      if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightIndex((prev) =>
        filteredOptions.length > 0 ? Math.min(prev + 1, filteredOptions.length - 1) : 0,
      );
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightIndex((prev) => Math.max(prev - 1, 0));
    } else if (event.key === 'Enter') {
      if (filteredOptions[highlightIndex]) {
        event.preventDefault();
        handleSelect(filteredOptions[highlightIndex]);
      }
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={triggerId}
          className="block text-xs font-semibold text-[var(--text-primary)]"
        >
          {label}
        </label>
        {rightMeta}
      </div>

      <button
        id={triggerId}
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-controls={open ? listboxId : undefined}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={cn(
          'liquid-input mt-1.5 flex h-11 w-full items-center justify-between gap-2 px-3.5 text-left text-sm transition',
          open && 'border-[var(--accent)] ring-2 ring-[var(--accent-soft)]',
          disabled && 'cursor-not-allowed opacity-60',
          error && 'border-red-500/60',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0 text-[var(--accent)]">{icon}</span>}
          {loading ? (
            <span className="flex items-center gap-2 truncate text-[var(--text-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent)]" aria-hidden="true" />
              <span>{loadingText}</span>
            </span>
          ) : selectedOption ? (
            <span className="truncate font-medium text-[var(--text-primary)]">
              {selectedOption.label}
              {selectedOption.badge ? (
                <span className="ml-1.5 font-mono text-[10px] font-medium text-[var(--accent)]">
                  ({selectedOption.badge})
                </span>
              ) : null}
            </span>
          ) : value ? (
            <span className="truncate font-medium text-[var(--text-primary)]">{value}</span>
          ) : (
            <span className="truncate text-[var(--text-muted)]">
              {disabled && disabledHint ? disabledHint : placeholder}
            </span>
          )}
        </span>

        <span className="flex shrink-0 items-center gap-1">
          {allowClear && !disabled && (selectedOption || value) && (
            <span
              role="button"
              tabIndex={0}
              aria-label={`Clear ${label}`}
              onClick={(e) => {
                e.stopPropagation();
                onChange('', null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  onChange('', null);
                }
              }}
              className="rounded-full p-1 text-[var(--text-muted)] transition hover:bg-[var(--glass-surface-subtle)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          )}
          <ChevronDown
            className={cn(
              'h-4 w-4 text-[var(--text-muted)] transition-transform duration-200',
              open && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </span>
      </button>

      {open && !disabled && (
        <div className="absolute right-0 left-0 z-40 mt-2 overflow-hidden rounded-2xl border border-[var(--glass-stroke)] bg-[var(--glass-surface-strong)] shadow-2xl backdrop-blur-2xl">
          <div className="border-b border-[var(--glass-stroke)] p-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder={searchPlaceholder}
                aria-label={`Search ${label}`}
                className="liquid-input h-9 w-full pr-8 pl-9 text-xs"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setQuery('');
                    setHighlightIndex(0);
                    searchInputRef.current?.focus();
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div
            id={listboxId}
            role="listbox"
            aria-label={label}
            className="max-h-60 overflow-y-auto p-1.5"
          >
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-6 text-xs text-[var(--text-secondary)]">
                <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" aria-hidden="true" />
                <span>{loadingText}</span>
              </div>
            ) : filteredOptions.length > 0 ? (
              <>
                {filteredOptions.map((opt, idx) => {
                  const active = opt.value === value;
                  const highlighted = idx === highlightIndex;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onMouseEnter={() => setHighlightIndex(idx)}
                      onClick={() => handleSelect(opt)}
                      className={cn(
                        'flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left transition',
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                          : highlighted
                            ? 'bg-[var(--glass-surface-subtle)] text-[var(--text-primary)]'
                            : 'text-[var(--text-primary)] hover:bg-[var(--glass-surface-subtle)]',
                      )}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {opt.label}
                          {opt.badge ? (
                            <span className="ml-1.5 font-mono text-[10px] font-medium text-[var(--accent)]">
                              ({opt.badge})
                            </span>
                          ) : null}
                        </p>
                        {opt.sublabel && (
                          <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                            {opt.sublabel}
                          </p>
                        )}
                      </div>
                      {active && (
                        <Check
                          className="h-4 w-4 shrink-0 text-[var(--accent)]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  );
                })}
                {totalMatches > filteredOptions.length && (
                  <p className="px-3 py-2 text-center font-mono text-[10px] text-[var(--text-muted)]">
                    Showing top {filteredOptions.length} of {totalMatches}. Keep typing to narrow down.
                  </p>
                )}
              </>
            ) : (
              <div className="px-3 py-5 text-center text-xs text-[var(--text-secondary)]">
                {emptyText}
              </div>
            )}
          </div>

          {footerAction && (
            <div className="border-t border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setQuery('');
                  footerAction.onClick();
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left transition hover:bg-[var(--glass-surface-strong)]"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[var(--accent)]">
                    {footerAction.label}
                  </p>
                  {footerAction.description && (
                    <p className="mt-0.5 truncate text-[11px] text-[var(--text-secondary)]">
                      {footerAction.description}
                    </p>
                  )}
                </div>
              </button>
            </div>
          )}
        </div>
      )}

      {helperText && !error && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          {helperText}
        </p>
      )}
      {error && <p className="mt-1 text-xs text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
