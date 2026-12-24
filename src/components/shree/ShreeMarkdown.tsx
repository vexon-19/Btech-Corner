'use client';

import React, { Component, memo, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Copy } from 'lucide-react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { cn } from '@/lib/utils';

const REMARK_PLUGINS = [remarkGfm, [remarkMath, { singleDollarTextMath: true }]] as const;
const REHYPE_PLUGINS = [
  [
    rehypeKatex,
    {
      throwOnError: false,
      strict: 'ignore',
      trust: false,
      output: 'htmlAndMathml',
    },
  ],
] as const;

const CODE_KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'function',
  'return',
  'if',
  'else',
  'for',
  'while',
  'do',
  'switch',
  'case',
  'break',
  'continue',
  'import',
  'export',
  'from',
  'default',
  'class',
  'extends',
  'new',
  'try',
  'catch',
  'finally',
  'throw',
  'async',
  'await',
  'true',
  'false',
  'null',
  'undefined',
  'def',
  'elif',
  'lambda',
  'pass',
  'with',
  'as',
  'in',
  'is',
  'not',
  'and',
  'or',
  'None',
  'True',
  'False',
  'print',
  'public',
  'private',
  'protected',
  'static',
  'void',
  'int',
  'float',
  'double',
  'char',
  'bool',
  'boolean',
  'string',
  'struct',
  'include',
  'typedef',
  'SELECT',
  'FROM',
  'WHERE',
  'INSERT',
  'INTO',
  'UPDATE',
  'DELETE',
  'JOIN',
  'ORDER',
  'GROUP',
  'BY',
  'CREATE',
  'TABLE',
  'VALUES',
  'LIMIT',
]);

const HIGHLIGHT_TOKEN_RE =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

const COMMENT_HASH_LANGS = new Set(['py', 'python', 'sh', 'bash', 'zsh', 'shell', 'yaml', 'yml', 'r']);

function highlightCodeLine(code: string, language: string): React.ReactNode[] {
  const lang = language.toLowerCase();
  const allowHashComment = COMMENT_HASH_LANGS.has(lang);
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;
  HIGHLIGHT_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = HIGHLIGHT_TOKEN_RE.exec(code)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(code.slice(lastIndex, match.index));
    }

    const token = match[0];
    const key = `tk-${match.index}`;

    if (
      token.startsWith('//') ||
      token.startsWith('/*') ||
      (allowHashComment && token.startsWith('#'))
    ) {
      nodes.push(
        <span key={key} className="shree-code-comment">
          {token}
        </span>,
      );
    } else if (
      token.startsWith('"') ||
      token.startsWith("'") ||
      token.startsWith('`')
    ) {
      nodes.push(
        <span key={key} className="shree-code-string">
          {token}
        </span>,
      );
    } else if (/^\d/.test(token)) {
      nodes.push(
        <span key={key} className="shree-code-number">
          {token}
        </span>,
      );
    } else if (
      CODE_KEYWORDS.has(token) ||
      (lang === 'sql' && CODE_KEYWORDS.has(token.toUpperCase()))
    ) {
      nodes.push(
        <span key={key} className="shree-code-keyword">
          {token}
        </span>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = HIGHLIGHT_TOKEN_RE.lastIndex;
  }

  if (lastIndex < code.length) {
    nodes.push(code.slice(lastIndex));
  }

  return nodes;
}

const SKIP_HIGHLIGHT_LANGS = new Set(['text', 'txt', 'plain', 'plaintext', 'output', 'math', 'latex']);

function CodeSnippet({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  const renderedCode = useMemo(() => {
    const cleanLang = language.trim().toLowerCase();
    if (!cleanLang || SKIP_HIGHLIGHT_LANGS.has(cleanLang) || code.length > 12_000) {
      return code;
    }
    return highlightCodeLine(code, cleanLang);
  }, [code, language]);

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
    <div className="shree-code-block my-3 w-full max-w-full overflow-hidden rounded-xl border border-[#283554] bg-[#0F172A] text-slate-100 shadow-xs">
      <div className="flex items-center justify-between gap-2 border-b border-[#283554] bg-[#162038] px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-slate-300">
        <span className="truncate">{language || 'code'}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={`Copy ${language || 'code'} snippet`}
          className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] text-slate-200 transition-colors hover:bg-[#243252] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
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
      <pre className="shree-code-pre w-full max-w-full overflow-x-auto p-3 font-mono text-[12px] leading-relaxed">
        <code>{renderedCode}</code>
      </pre>
    </div>
  );
}

function isSafeLink(href?: string): href is string {
  if (!href) return false;
  if (href.startsWith('/') || href.startsWith('#')) return true;
  try {
    const parsed = new URL(href);
    return (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    );
  } catch {
    return false;
  }
}

const MATH_SIGNAL_RE = /[=+\-*/^_\\<>×÷±≈≤≥∞∑∫√∂πθΩαβγλμσΔφ{}()]/;
const CURRENCY_LEADING_RE = /^\d{1,3}(?:,\d{3})*(?:\.\d+)?(?:\s|$|[,.;:!?)\]/—–-]|[kKmMbB]\b)/;

/**
 * Escapes probable currency dollar signs (e.g. "$100 and $200", "$19.99", "$10-$20")
 * outside math blocks while preserving genuine numeric LaTeX like "$1 + 2 = 3$",
 * "$2x$", "$10^3$", and "$0.5$".
 */
function escapeCurrencyDollarsInLine(line: string): string {
  if (!line.includes('$')) return line;

  // Don't rewrite lines containing explicit LaTeX display math tokens outside $$ handling
  let out = '';
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Preserve escaped dollar signs
    if (ch === '\\' && line[i + 1] === '$') {
      out += '\\$';
      i += 2;
      continue;
    }

    // Preserve display math $$...$$ inside the same line
    if (ch === '$' && line[i + 1] === '$') {
      const closeIdx = line.indexOf('$$', i + 2);
      if (closeIdx !== -1) {
        out += line.slice(i, closeIdx + 2);
        i = closeIdx + 2;
        continue;
      }
      // Unclosed trailing $$ during streaming — leave untouched for graceful rendering
      out += line.slice(i);
      break;
    }

    if (ch === '$') {
      const rest = line.slice(i + 1);
      const startsWithSpace = rest.length === 0 || /^\s/.test(rest);
      const startsWithCurrencyNumber = /^\d/.test(rest) && CURRENCY_LEADING_RE.test(rest);

      if (startsWithSpace) {
        out += '\\$';
        i += 1;
        continue;
      }

      // Check candidate closing single `$` on the same line
      let closeIdx = -1;
      for (let j = i + 1; j < line.length; j += 1) {
        if (line[j] === '\\' && line[j + 1] === '$') {
          j += 1;
          continue;
        }
        if (line[j] === '$') {
          closeIdx = j;
          break;
        }
      }

      // Unpaired `$` (e.g. "Price is $50"): escape so it stays literal
      if (closeIdx === -1) {
        out += '\\$';
        i += 1;
        continue;
      }

      const inner = line.slice(i + 1, closeIdx);
      const endsWithSpace = /\s$/.test(inner);
      const isSimpleCurrency =
        startsWithCurrencyNumber &&
        (/^\d{1,3}(?:,\d{3})*(?:\.\d+)?(?:\s*[kKmMbB])?[\s\-–—,/]*$/.test(inner) ||
          /\b(?:and|or|to|per|for|is|was|are|costs?|price|tax|fee|off|each|only|about|over|under|from|more|less)\b/i.test(
            inner,
          ));
      const looksLikeCurrencyPair =
        isSimpleCurrency && !inner.includes('\\') && !/[=^_{}]/.test(inner);

      if (endsWithSpace || looksLikeCurrencyPair) {
        out += '\\$';
        i += 1;
        continue;
      }

      // Genuine inline math (e.g. $V = I \times R$, $1 + 2 = 3$, $x_1$, $0.5$)
      const isSingleNumberOrMath =
        MATH_SIGNAL_RE.test(inner) || /^[A-Za-z0-9.,\s]+$/.test(inner);
      if (isSingleNumberOrMath) {
        out += line.slice(i, closeIdx + 1);
        i = closeIdx + 1;
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

function normalizeTextSegment(segment: string): string {
  // Convert alternative LaTeX delimiters \[...\] and \(...\) outside code spans
  const withDisplay = segment.replace(
    /(?<!\\)\\\[([\s\S]*?)(?<!\\)\\\]/g,
    (_m, expr: string) => `\n\n$$\n${expr.trim()}\n$$\n\n`,
  );
  const withInline = withDisplay.replace(
    /(?<!\\)\\\(([^\n]*?)(?<!\\)\\\)/g,
    (_m, expr: string) => `$${expr.trim()}$`,
  );

  // Process line by line while preserving multiline $$ ... $$ display math blocks
  const lines = withInline.split('\n');
  const result: string[] = [];
  let inDisplayMath = false;

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? '';
    const trimmed = line.trim();

    if (inDisplayMath) {
      result.push(line);
      if (trimmed.endsWith('$$')) {
        inDisplayMath = false;
        const nextLine = lines[idx + 1];
        if (nextLine !== undefined && nextLine.trim() !== '') {
          result.push('');
        }
      }
      continue;
    }

    // Table row: keep row intact on one line and convert inline $$...$$ to $...$ so GFM tables stay valid
    if (trimmed.startsWith('|') && trimmed.includes('|', 1)) {
      const tableSafeLine = line.replace(/\$\$([^$\n]+)\$\$/g, (_m, expr: string) => `$${expr.trim()}$`);
      result.push(escapeCurrencyDollarsInLine(tableSafeLine));
      continue;
    }

    // Single-line standalone display equation: $$ ... $$
    if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4) {
      if (result.length > 0 && result[result.length - 1]?.trim() !== '') {
        result.push('');
      }
      const expr = trimmed.slice(2, -2).trim();
      result.push('$$');
      result.push(expr);
      result.push('$$');
      const nextLine = lines[idx + 1];
      if (nextLine !== undefined && nextLine.trim() !== '') {
        result.push('');
      }
      continue;
    }

    // Start of multiline display equation: $$
    if (trimmed.startsWith('$$')) {
      if (result.length > 0 && result[result.length - 1]?.trim() !== '') {
        result.push('');
      }
      result.push(line);
      inDisplayMath = true;
      continue;
    }

    result.push(escapeCurrencyDollarsInLine(line));
  }

  return result.join('\n');
}

function normalizeInlineCodeProtected(chunk: string): string {
  // Split around inline code spans (`...` or ``...``) so code samples containing $ or \[ are untouched
  const parts = chunk.split(/(``[\s\S]*?``|`[^`\n]+`)/g);
  return parts
    .map((part, idx) => (idx % 2 === 1 ? part : normalizeTextSegment(part)))
    .join('');
}

/**
 * Normalizes real-world Gemini / academic Markdown + LaTeX output before passing
 * to react-markdown while leaving fenced and inline code completely untouched.
 */
export function normalizeShreeMarkdown(raw: string): string {
  if (!raw) return '';
  const normalized = raw.replace(/\r\n/g, '\n');

  // Split out fenced code blocks (supports ``` and ~~~, including unclosed trailing fence while streaming)
  const fenceRegex = /((?:```|~~~)[^\n]*\n[\s\S]*?(?:\n(?:```|~~~)[ \t]*(?=\n|$)|$))/g;
  const segments = normalized.split(fenceRegex);

  return segments
    .map((segment, idx) => (idx % 2 === 1 ? segment : normalizeInlineCodeProtected(segment)))
    .join('');
}

const MARKDOWN_COMPONENTS: Components = {
  h1({ children }) {
    return (
      <h1 className="mt-3.5 mb-2 font-serif text-lg font-semibold leading-snug text-[var(--shree-text-primary)] first:mt-0">
        {children}
      </h1>
    );
  },
  h2({ children }) {
    return (
      <h2 className="mt-3.5 mb-1.5 font-serif text-base font-semibold leading-snug text-[var(--shree-text-primary)] first:mt-0">
        {children}
      </h2>
    );
  },
  h3({ children }) {
    return (
      <h3 className="mt-3 mb-1.5 font-serif text-[14.5px] font-semibold leading-snug text-[var(--shree-text-primary)] first:mt-0">
        {children}
      </h3>
    );
  },
  h4({ children }) {
    return (
      <h4 className="mt-2.5 mb-1 text-[13.5px] font-semibold text-[var(--shree-text-primary)] first:mt-0">
        {children}
      </h4>
    );
  },
  h5({ children }) {
    return (
      <h5 className="mt-2 mb-1 text-[13px] font-semibold text-[var(--shree-text-primary)] first:mt-0">
        {children}
      </h5>
    );
  },
  h6({ children }) {
    return (
      <h6 className="mt-2 mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--shree-text-secondary)] first:mt-0">
        {children}
      </h6>
    );
  },
  p({ children }) {
    return <p className="my-1.5 text-[13.5px] leading-relaxed first:mt-0 last:mb-0">{children}</p>;
  },
  strong({ children }) {
    return <strong className="font-semibold text-[var(--shree-text-primary)]">{children}</strong>;
  },
  em({ children }) {
    return <em className="italic">{children}</em>;
  },
  ul({ children }) {
    return <ul className="shree-md-list my-2 list-disc space-y-1 pl-5 text-[13.5px]">{children}</ul>;
  },
  ol({ children }) {
    return (
      <ol className="shree-md-list my-2 list-decimal space-y-1 pl-5 text-[13.5px]">{children}</ol>
    );
  },
  li({ children }) {
    return <li className="leading-relaxed">{children}</li>;
  },
  blockquote({ children }) {
    return (
      <blockquote className="my-2.5 rounded-r-xl border-l-[3px] border-[var(--shree-send-bg)] bg-[var(--shree-accent-soft-bg)]/50 px-3.5 py-2 text-[13px] italic text-[var(--shree-text-secondary)]">
        {children}
      </blockquote>
    );
  },
  hr() {
    return <hr className="my-3.5 border-0 border-t border-[var(--shree-divider)]" />;
  },
  a({ href, children }) {
    if (!isSafeLink(href)) {
      return <span>{children}</span>;
    }
    if (href.startsWith('/') || href.startsWith('#')) {
      return (
        <Link
          href={href}
          className="font-semibold text-[var(--shree-accent-text)] underline decoration-[var(--shree-chip-border)] underline-offset-2 hover:decoration-[var(--shree-send-bg)]"
        >
          {children}
        </Link>
      );
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold text-[var(--shree-accent-text)] underline decoration-[var(--shree-chip-border)] underline-offset-2 hover:decoration-[var(--shree-send-bg)]"
      >
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="shree-md-table-wrap my-3 w-full max-w-full overflow-x-auto rounded-xl border border-[var(--shree-divider)]">
        <table className="shree-md-table w-full border-collapse text-left text-[12.5px]">
          {children}
        </table>
      </div>
    );
  },
  thead({ children }) {
    return (
      <thead className="border-b border-[var(--shree-divider)] bg-[var(--shree-control-bg)] text-[var(--shree-text-primary)]">
        {children}
      </thead>
    );
  },
  tbody({ children }) {
    return <tbody className="divide-y divide-[var(--shree-divider)]">{children}</tbody>;
  },
  tr({ children }) {
    return <tr className="transition-colors">{children}</tr>;
  },
  th({ children }) {
    return <th className="px-3 py-2 font-semibold whitespace-nowrap">{children}</th>;
  },
  td({ children }) {
    return <td className="px-3 py-2 align-top text-[var(--shree-text-primary)]">{children}</td>;
  },
  pre({ children }) {
    const childArray = React.Children.toArray(children);
    const first = childArray[0];
    if (React.isValidElement<{ className?: string; children?: React.ReactNode }>(first)) {
      const className = first.props.className ?? '';
      const langMatch = className.match(/language-([^\s]+)/);
      const language = langMatch ? langMatch[1] : '';
      const rawCode = String(first.props.children ?? '').replace(/\n$/, '');
      return <CodeSnippet language={language} code={rawCode} />;
    }
    return (
      <pre className="my-2.5 w-full max-w-full overflow-x-auto rounded-xl border border-[#283554] bg-[#0F172A] p-3 font-mono text-[12px] text-slate-100">
        {children}
      </pre>
    );
  },
  code({ className, children, ...props }) {
    // Fenced code blocks are handled by `pre`; style inline code spans only
    if (className && /language-/.test(className)) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        className="rounded-md border border-[var(--shree-chip-border)] bg-[var(--shree-accent-soft-bg)] px-1.5 py-0.5 font-mono text-[0.86em] text-[var(--shree-accent-text)]"
        {...props}
      >
        {children}
      </code>
    );
  },
};

interface ErrorBoundaryProps {
  fallbackContent: string;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  lastContent: string;
}

class ShreeMarkdownErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, lastContent: '' };

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: ErrorBoundaryProps,
    state: ErrorBoundaryState,
  ): Partial<ErrorBoundaryState> | null {
    if (props.fallbackContent !== state.lastContent) {
      return { hasError: false, lastContent: props.fallbackContent };
    }
    return null;
  }

  render() {
    if (this.state.hasError) {
      return (
        <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[var(--shree-text-primary)]">
          {this.props.fallbackContent}
        </p>
      );
    }
    return this.props.children;
  }
}

function ShreeMarkdownInner({
  content,
  className,
}: {
  content: string;
  className?: string;
}) {
  const prepared = useMemo(() => normalizeShreeMarkdown(content), [content]);

  return (
    <div
      className={cn(
        'shree-markdown min-w-0 max-w-full break-words text-[var(--shree-assistant-bubble-text)]',
        className,
      )}
    >
      <ShreeMarkdownErrorBoundary fallbackContent={content}>
        <ReactMarkdown
          remarkPlugins={REMARK_PLUGINS as unknown as Parameters<typeof ReactMarkdown>[0]['remarkPlugins']}
          rehypePlugins={REHYPE_PLUGINS as unknown as Parameters<typeof ReactMarkdown>[0]['rehypePlugins']}
          components={MARKDOWN_COMPONENTS}
        >
          {prepared}
        </ReactMarkdown>
      </ShreeMarkdownErrorBoundary>
    </div>
  );
}

export const ShreeMarkdown = memo(ShreeMarkdownInner);
