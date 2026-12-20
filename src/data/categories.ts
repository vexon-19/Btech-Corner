import type { AcademicCategory, ContributorBadgeDefinition } from '@/types';

export const ACADEMIC_CATEGORIES: AcademicCategory[] = [
  {
    id: 'cat-notes',
    index: '01',
    slug: 'notes',
    name: 'Notes',
    shortName: 'Notes',
    description:
      'Unit-wise lecture notes, clean handwritten syntheses, and syllabus-aligned summaries organized by branch and semester.',
    acceptedFormats: ['PDF', 'Images'],
    typicalUseCase: 'Daily lecture revision & exam prep',
  },
  {
    id: 'cat-pyqs',
    index: '02',
    slug: 'pyqs',
    name: 'Previous Year Questions',
    shortName: 'PYQs',
    description:
      'Mid-sem, end-sem, and university question papers indexed by academic session and subject code for targeted exam practice.',
    acceptedFormats: ['PDF', 'Images'],
    typicalUseCase: 'Pattern analysis & mock practice',
  },
  {
    id: 'cat-practicals',
    index: '03',
    slug: 'practical-manuals',
    name: 'Practical Manuals',
    shortName: 'Practicals',
    description:
      'Structured laboratory manuals, viva preparation guides, and apparatus procedures tailored to engineering coursework.',
    acceptedFormats: ['PDF'],
    typicalUseCase: 'Lab preparation & viva readiness',
  },
  {
    id: 'cat-labs',
    index: '04',
    slug: 'lab-experiments',
    name: 'Lab Experiments',
    shortName: 'Lab Files',
    description:
      'Documented experiment records, algorithm implementations, circuit outputs, and verified observation sheets.',
    acceptedFormats: ['PDF', 'Images'],
    typicalUseCase: 'Practical execution & verification',
  },
  {
    id: 'cat-assignments',
    index: '05',
    slug: 'assignment-solutions',
    name: 'Assignment Solutions',
    shortName: 'Assignments',
    description:
      'Peer-reviewed problem walkthroughs and worked derivations designed to clarify difficult coursework concepts.',
    acceptedFormats: ['PDF', 'Images'],
    typicalUseCase: 'Conceptual clarity & problem solving',
  },
  {
    id: 'cat-ppts',
    index: '06',
    slug: 'ppts',
    name: 'PPTs',
    shortName: 'Presentations',
    description:
      'Classroom slide decks, seminar presentations, and technical project decks shared across engineering units.',
    acceptedFormats: ['PPT', 'PPTX', 'PDF'],
    typicalUseCase: 'Visual concept review & seminars',
  },
  {
    id: 'cat-reference',
    index: '07',
    slug: 'reference-materials',
    name: 'Reference Materials',
    shortName: 'References',
    description:
      'Curated reading lists, formula sheets, standard documentation guides, and deep-dive technical references.',
    acceptedFormats: ['PDF', 'PPT/PPTX'],
    typicalUseCase: 'Deep mastery & interview fundamentals',
  },
  {
    id: 'cat-other',
    index: '08',
    slug: 'other-study-materials',
    name: 'Other Study Materials',
    shortName: 'Study Guides',
    description:
      'Cheat sheets, syllabus copies, project guidelines, and supplementary study aids that keep semesters organized.',
    acceptedFormats: ['PDF', 'PPT/PPTX', 'Images'],
    typicalUseCase: 'Quick reference & syllabus tracking',
  },
];

export const CONTRIBUTOR_BADGES: ContributorBadgeDefinition[] = [
  {
    id: 'badge-first-contributor',
    name: 'First Contributor',
    criterion: '1st Approved Upload',
    description:
      'Awarded automatically once a student’s very first submitted academic resource passes moderation review.',
    tier: 'foundation',
  },
  {
    id: 'badge-knowledge-sharer',
    name: 'Knowledge Sharer',
    criterion: '5+ Approved Resources',
    description:
      'Recognizes consistent academic generosity across notes, practical manuals, and subject documentation.',
    tier: 'community',
  },
  {
    id: 'badge-community-helper',
    name: 'Community Helper',
    criterion: 'Helpful Peer Votes & Answers',
    description:
      'Earned by students whose uploads and branch discussions consistently resolve real doubts for peers.',
    tier: 'community',
  },
  {
    id: 'badge-top-contributor',
    name: 'Top Contributor',
    criterion: 'Leading Verified Impact',
    description:
      'Reserved for top-impact contributors whose approved materials sustain entire semesters across their branch.',
    tier: 'excellence',
  },
];

export const CONFIGURABLE_BRANCH_EXAMPLES = [
  'CSE',
  'CSE Cybersecurity',
  'CSE AI & ML',
  'IT',
  'Electronics & Communication',
  'Electrical',
  'Mechanical',
  'Civil',
] as const;
