'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BookOpen, CheckCircle2, FileText, HelpCircle, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StudyModePreview {
  id: string;
  label: string;
  icon: typeof BookOpen;
  promptExample: string;
  structuredResponseTitle: string;
  bullets: string[];
}

const STUDY_MODES: StudyModePreview[] = [
  {
    id: 'explain',
    label: 'Explain Concepts',
    icon: BookOpen,
    promptExample:
      'Break down RSA public-key encryption step by step for a Semester 4 exam answer.',
    structuredResponseTitle: 'Concept Breakdown · Exam-Ready Structure',
    bullets: [
      'Core Intuition: Asymmetric key pairs (public encryption key, private decryption key).',
      'Mathematical Steps: Prime selection (p, q), modulus n = p·q, Euler totient φ(n), modular inverse d.',
      'Common Viva Pitfall: Why small primes compromise factorization security.',
    ],
  },
  {
    id: 'summarize',
    label: 'Summarize PDFs',
    icon: FileText,
    promptExample:
      'Synthesize Unit 3 Operating Systems lecture PDF into crisp 10-minute revision bullets.',
    structuredResponseTitle: 'Document Synthesis · Key Takeaways',
    bullets: [
      'Process Scheduling: FCFS, SJF, Round Robin turnaround vs waiting time comparison.',
      'Deadlock Conditions: Mutual exclusion, hold & wait, no preemption, circular wait.',
      'Exam Checklist: 4 high-yield numerical patterns highlighted in uploaded unit notes.',
    ],
  },
  {
    id: 'mcq',
    label: 'Practice MCQs',
    icon: HelpCircle,
    promptExample:
      'Generate 5 conceptual MCQs with detailed answer explanations from Database Normalization.',
    structuredResponseTitle: 'Self-Assessment Format · Answer Rationales',
    bullets: [
      'Conceptual Question Stem anchored directly to selected semester study material.',
      '4 Plausible Engineering Options avoiding trivial guessing cues.',
      'Verified Explanation showing why the right normal form holds and distractors fail.',
    ],
  },
];

export function AIAssistantShowcase() {
  const [activeId, setActiveId] = useState<string>('explain');
  const prefersReduced = useReducedMotion();

  const current = STUDY_MODES.find((item) => item.id === activeId) ?? STUDY_MODES[0];

  return (
    <div className="liquid-card overflow-hidden">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-5 py-4 sm:px-7">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <span className="font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--text-primary)]">
            AI Study Assistant · Architecture Preview
          </span>
        </div>
        <span className="rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 font-mono text-[10px] font-medium tracking-[0.12em] uppercase text-[var(--accent)]">
          Phase 5 Server Integration
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] p-3 sm:px-6">
        {STUDY_MODES.map((item) => {
          const Icon = item.icon;
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveId(item.id)}
              className={cn(
                'flex flex-1 items-center justify-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition-all duration-200',
                active
                  ? 'border-transparent bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)]'
                  : 'border-[var(--glass-stroke)] bg-[var(--glass-surface)] text-[var(--text-secondary)] hover:bg-[var(--glass-surface-strong)] hover:text-[var(--text-primary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive Output Preview */}
      <motion.div
        key={current.id}
        initial={prefersReduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="space-y-5 p-6 sm:p-8"
      >
        <div className="rounded-2xl border border-[var(--accent-border)] bg-[var(--accent-soft)] p-4">
          <p className="font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--accent)]">
            Example Student Query
          </p>
          <p className="mt-1.5 text-sm font-medium text-[var(--text-primary)]">
            “{current.promptExample}”
          </p>
        </div>

        <div>
          <p className="mb-3 font-mono text-[11px] tracking-[0.14em] uppercase text-[var(--accent)]">
            {current.structuredResponseTitle}
          </p>
          <ul className="space-y-3">
            {current.bullets.map((bullet) => (
              <li
                key={bullet}
                className="flex items-start gap-2.5 text-sm leading-relaxed text-[var(--text-secondary)]"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent)]"
                  aria-hidden="true"
                />
                <span>{bullet}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="border-t border-[var(--glass-stroke)] pt-4 font-mono text-[11px] text-[var(--text-muted)]">
          Server-side API protection & rate limits planned in Phase 5 — never exposes keys to client code.
        </p>
      </motion.div>
    </div>
  );
}
