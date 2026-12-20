'use client';

import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { BookMarked, FileSpreadsheet, Lock, MessageSquareText, Users } from 'lucide-react';
import { cn } from '@/lib/utils';

interface BranchPreview {
  id: string;
  name: string;
  code: string;
  focusSubjects: string[];
  practicalTrack: string;
  discussionFocus: string;
}

const BRANCH_PREVIEWS: BranchPreview[] = [
  {
    id: 'cse-cyber',
    name: 'CSE Cybersecurity',
    code: 'CYB',
    focusSubjects: ['Network Security & Cryptography', 'Operating Systems', 'Computer Networks'],
    practicalTrack: 'Packet analysis manuals & secure shell lab records',
    discussionFocus: 'Branch peers collaborating on security labs & semester PYQs',
  },
  {
    id: 'cse-aiml',
    name: 'CSE AI & ML',
    code: 'AIML',
    focusSubjects: ['Machine Learning Foundations', 'Linear Algebra & Stats', 'Data Structures'],
    practicalTrack: 'Model evaluation notebooks & structured algorithm lab files',
    discussionFocus: 'Peer walkthroughs on mathematical derivations & project decks',
  },
  {
    id: 'cse-core',
    name: 'Computer Science (CSE)',
    code: 'CSE',
    focusSubjects: ['DBMS', 'Design & Analysis of Algorithms', 'Software Engineering'],
    practicalTrack: 'SQL lab records, OS simulation files & system design PPTs',
    discussionFocus: 'Cross-semester doubt clearing & core engineering study circles',
  },
  {
    id: 'it',
    name: 'Information Technology',
    code: 'IT',
    focusSubjects: ['Web Engineering', 'Cloud Fundamentals', 'Computer Architecture'],
    practicalTrack: 'Full-stack lab manuals & assignment solution guides',
    discussionFocus: 'Subject-wise resource requests & unit revision threads',
  },
];

export function BranchContextShowcase() {
  const [selectedId, setSelectedId] = useState<string>(BRANCH_PREVIEWS[0].id);
  const prefersReduced = useReducedMotion();

  const active = BRANCH_PREVIEWS.find((b) => b.id === selectedId) ?? BRANCH_PREVIEWS[0];

  return (
    <div className="liquid-card overflow-hidden">
      {/* Selector Rail */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--glass-stroke)] bg-[var(--glass-surface-subtle)] px-5 py-4 sm:px-7">
        <div className="flex items-center gap-2">
          <Lock className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span className="font-mono text-[11px] font-medium tracking-[0.14em] uppercase text-[var(--text-secondary)]">
            Configurable Branch Environment Preview
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Sample branch environments">
          {BRANCH_PREVIEWS.map((branch) => {
            const isSelected = branch.id === selectedId;
            return (
              <button
                key={branch.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedId(branch.id)}
                className={cn(
                  'rounded-full border px-3.5 py-1.5 font-mono text-[11px] font-medium tracking-[0.08em] uppercase transition-all duration-200',
                  isSelected
                    ? 'border-transparent bg-gradient-to-r from-[var(--accent)] to-[var(--accent-secondary)] text-[var(--accent-foreground)] shadow-[0_6px_16px_-6px_var(--accent-glow)]'
                    : 'border-[var(--glass-stroke)] bg-[var(--glass-surface)] text-[var(--text-secondary)] hover:bg-[var(--glass-surface-strong)] hover:text-[var(--text-primary)]',
                )}
              >
                {branch.code}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preview Body */}
      <motion.div
        key={active.id}
        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="grid grid-cols-1 divide-y divide-[var(--glass-stroke)] lg:grid-cols-12 lg:divide-x lg:divide-y-0"
      >
        <div className="p-6 sm:p-8 lg:col-span-5">
          <p className="font-mono text-[10px] tracking-[0.18em] uppercase text-[var(--accent)]">
            Authenticated Student Context
          </p>
          <h4 className="mt-2 font-serif text-2xl font-medium text-[var(--text-primary)]">
            {active.name}
          </h4>
          <p className="mt-3 text-sm leading-relaxed text-[var(--text-secondary)]">
            Upon login, students automatically enter their verified college, branch, and semester
            environment without re-selecting filters or impersonating other tracks.
          </p>
          <div className="mt-6 border-t border-[var(--glass-stroke)] pt-4">
            <p className="mb-2.5 font-mono text-[10px] tracking-[0.16em] uppercase text-[var(--text-secondary)]">
              Example Branch Subjects
            </p>
            <ul className="space-y-2">
              {active.focusSubjects.map((subj) => (
                <li
                  key={subj}
                  className="flex items-center gap-2 text-xs font-medium text-[var(--text-primary)]"
                >
                  <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                  <span>{subj}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--glass-stroke)] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:col-span-7">
          <div className="p-6 sm:p-7">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <BookMarked className="h-4 w-4" aria-hidden="true" />
            </div>
            <h5 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Semester-Scoped Library
            </h5>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Direct access to unit-wise notes, previous year papers, and faculty-aligned PPTs
              filtered strictly to {active.name}.
            </p>
          </div>
          <div className="p-6 sm:p-7">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </div>
            <h5 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Practical & Lab Manuals
            </h5>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {active.practicalTrack}.
            </p>
          </div>
          <div className="p-6 sm:p-7">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <MessageSquareText className="h-4 w-4" aria-hidden="true" />
            </div>
            <h5 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Branch Discussions
            </h5>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              {active.discussionFocus}.
            </p>
          </div>
          <div className="p-6 sm:p-7">
            <div className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent)]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </div>
            <h5 className="mt-4 text-sm font-semibold text-[var(--text-primary)]">
              Classmate Discovery
            </h5>
            <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
              Discover peers within the same branch & study groups while keeping private enrollment
              and contact details protected.
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
