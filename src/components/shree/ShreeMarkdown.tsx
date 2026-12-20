'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/utils';

function CodeSnippet({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <div className="my-2.5 w-full max-w-full overflow-hidden rounded-xl border border-[#283554] bg-[#0F172A] text-slate-100 shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-[#283554] bg-[#162038] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-300">
        <span className="truncate">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-slate-200 transition-colors hover:bg-[#243252] hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="w-full max-w-full overflow-x-auto p-3 font-mono text-[12px] leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function isSafeLink(href: string): boolean {
  if (href.startsWith('/')) return true;
  try {
    const parsed = new URL(href);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInline(text: string): React.ReactNode[] {
  const tokenRegex =
    /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\)|\\\([^)]+\\\)|\$[^$\n]+\$)/g;
  const nodes: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      nodes.push(text.slice(lastIdx, match.index));
    }

    const token = match[0];
    const key = `t-${match.index}`;

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key} className="font-semibold text-[var(--text-primary)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={key} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key}
          className="rounded-md border border-[var(--shree-chip-border)] bg-[var(--shree-accent-soft-bg)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--shree-accent-text)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (
      (token.startsWith('\\(') && token.endsWith('\\)')) ||
      (token.startsWith('$') && token.endsWith('$'))
    ) {
      const formula = token.startsWith('\\(') ? token.slice(2, -2) : token.slice(1, -1);
      nodes.push(
        <span
          key={key}
          className="inline-block rounded-md border border-[var(--shree-chip-border)] bg-[var(--shree-accent-soft-bg)] px-1.5 py-0.5 font-mono text-[0.88em] text-[var(--shree-text-primary)]"
        >
          {formula}
        </span>,
      );
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (m && isSafeLink(m[2])) {
        const href = m[2];
        if (href.startsWith('/')) {
          nodes.push(
            <Link
              key={key}
              href={href}
              className="font-semibold text-[var(--accent)] underline decoration-[var(--accent-border)] underline-offset-2 hover:decoration-[var(--accent)]"
            >
              {m[1]}
            </Link>,
          );
        } else {
          nodes.push(
            <a
              key={key}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[var(--accent)] underline decoration-[var(--accent-border)] underline-offset-2"
            >
              {m[1]}
            </a>,
          );
        }
      } else {
        nodes.push(token);
      }
    }

    lastIdx = tokenRegex.lastIndex;
  }

  if (lastIdx < text.length) {
    nodes.push(text.slice(lastIdx));
  }

  return nodes;
}

export function ShreeMarkdown({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code blocks
    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push(
        <CodeSnippet key={`code-${i}`} language={language} code={codeLines.join('\n')} />,
      );
      continue;
    }

    // Display formula block ($$ ... $$)
    if (trimmed.startsWith('$$')) {
      const formulaLines: string[] = [];
      if (trimmed.length > 4 && trimmed.endsWith('$$')) {
        formulaLines.push(trimmed.slice(2, -2).trim());
        i += 1;
      } else {
        i += 1;
        while (i < lines.length && !(lines[i] ?? '').trim().endsWith('$$')) {
          formulaLines.push(lines[i] ?? '');
          i += 1;
        }
        if (i < lines.length) i += 1;
      }
      blocks.push(
        <div
          key={`math-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-[var(--shree-chip-border)] bg-[var(--shree-accent-soft-bg)] px-3.5 py-2.5 font-mono text-xs text-[var(--shree-text-primary)]"
        >
          {formulaLines.join('\n')}
        </div>,
      );
      continue;
    }

    // Headings
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2];
      blocks.push(
        <div
          key={`h-${i}`}
          className={cn(
            'font-serif font-medium text-[var(--text-primary)]',
            level === 1 ? 'mt-3 mb-1.5 text-base' : level === 2 ? 'mt-2.5 mb-1 text-sm' : 'mt-2 mb-1 text-[13px]',
          )}
        >
          {renderInline(text)}
        </div>,
      );
      i += 1;
      continue;
    }

    // Blockquotes
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? '').trim().startsWith('>')) {
        quoteLines.push((lines[i] ?? '').trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push(
        <blockquote
          key={`q-${i}`}
          className="my-2 border-l-2 border-[var(--accent)] pl-3 text-xs italic text-[var(--text-secondary)]"
        >
          {renderInline(quoteLines.join(' '))}
        </blockquote>,
      );
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${i}`} className="my-1.5 space-y-1 pl-4 text-[13px] list-disc">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test((lines[i] ?? '').trim())) {
        items.push((lines[i] ?? '').trim().replace(/^\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${i}`} className="my-1.5 space-y-1 pl-4 text-[13px] list-decimal">
          {items.map((item, idx) => (
            <li key={idx} className="leading-relaxed">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph (gather contiguous non-special lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = (lines[i] ?? '').trim();
      if (
        !cur ||
        cur.startsWith('```') ||
        cur.startsWith('$$') ||
        cur.startsWith('>') ||
        /^(#{1,3})\s+/.test(cur) ||
        /^[-*•]\s+/.test(cur) ||
        /^\d+[.)]\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }

    blocks.push(
      <p key={`p-${i}`} className="my-1 text-[13px] leading-relaxed">
        {renderInline(paraLines.join(' '))}
      </p>,
    );
  }

  return <div className={cn('min-w-0 max-w-full space-y-1.5 break-words', className)}>{blocks}</div>;
}
