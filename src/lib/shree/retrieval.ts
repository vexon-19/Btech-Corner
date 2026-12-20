import {
  buildTokenBigrams,
  getShreeKnowledgeIndex,
  tokenizeKnowledgeText,
  type ShreeKnowledgeChunk,
} from '@/lib/shree/knowledge-base';
import type { ShreePageContext } from '@/types/shree';

export interface ShreeRetrievedKnowledgeItem {
  chunkId: string;
  docId: string;
  docTitle: string;
  sectionHeading: string;
  category: string;
  routes: string[];
  lastVerified: string;
  version: string;
  content: string;
  score: number;
}

// Hinglish + common student phrasing -> canonical English documentation terms
const QUERY_SYNONYM_MAP: Record<string, string[]> = {
  daalu: ['upload', 'submit'],
  daalna: ['upload', 'submit'],
  daal: ['upload', 'submit'],
  bheju: ['upload', 'submit'],
  chadhana: ['upload', 'submit'],
  browse: ['search', 'filter', 'library', 'resources'],
  find: ['search', 'filter', 'library', 'resources'],
  step: ['steps', 'workflow', 'upload', 'resources'],
  steps: ['workflow', 'upload', 'guide'],
  notes: ['notes', 'resources', 'library'],
  pyq: ['pyqs', 'previous', 'year', 'questions', 'papers'],
  pyqs: ['pyqs', 'previous', 'year', 'questions', 'papers'],
  purane: ['previous', 'year', 'pyqs', 'papers'],
  paper: ['pyqs', 'question', 'papers'],
  papers: ['pyqs', 'question', 'papers'],
  attach: ['attachments', 'chat', 'limitations', 'upload'],
  attachment: ['attachments', 'chat', 'limitations', 'upload'],
  attachments: ['attach', 'chat', 'limitations', 'upload'],
  attack: ['attacking', 'cybersecurity', 'safety', 'exploitation'],
  exploit: ['exploitation', 'cybersecurity', 'safety', 'unauthorized'],
  vulnerable: ['vulnerability', 'cybersecurity', 'safety'],
  hack: ['cybersecurity', 'unauthorized', 'exploitation'],
  prompt: ['prompts', 'instructions', 'secrets', 'privacy'],
  instructions: ['system', 'secrets', 'privacy'],
  gemini_api_key: ['secrets', 'privacy', 'api', 'key'],
  service: ['service-role', 'privacy', 'secrets'],
  secrets: ['privacy', 'rls', 'key', 'gemini_api_key'],
  passwords: ['password', 'credential', 'privacy', 'security'],
  password: ['passwords', 'credential', 'privacy', 'reset'],
  dikhai: ['visible', 'pending_review', 'approved', 'moderation'],
  dikh: ['visible', 'pending_review', 'approved', 'moderation'],
  nazar: ['visible', 'pending_review', 'approved'],
  gayab: ['pending_review', 'rejected', 'deleted'],
  approve: ['approved', 'moderation', 'pending_review'],
  approval: ['approved', 'moderation', 'pending_review'],
  pending: ['pending_review', 'moderation', 'uploads'],
  rejected: ['rejected', 'moderation_notes', 'moderation'],
  reject: ['rejected', 'moderation_notes', 'moderation'],
  login: ['login', 'sign', 'oauth', 'authentication'],
  signin: ['login', 'authentication'],
  signup: ['register', 'registration', 'onboarding'],
  register: ['register', 'registration', 'enrollment'],
  onboarding: ['onboarding', 'oauth', 'google', 'github'],
  bhool: ['forgot', 'reset', 'password'],
  forgot: ['forgot', 'reset', 'password'],
  verify: ['verify', 'verification', 'email_verified', 'resend'],
  verification: ['verify', 'verification', 'email_verified', 'resend'],
  oauth: ['google', 'github', 'onboarding', 'callback'],
  google: ['google', 'oauth', 'onboarding'],
  github: ['github', 'oauth', 'onboarding'],
  enrollment: ['enrollment', 'student_private_details', 'privacy', 'locked'],
  roll: ['enrollment', 'student_private_details'],
  phone: ['contact_number', 'privacy', 'student_private_details'],
  mobile: ['contact_number', 'privacy', 'student_private_details'],
  private: ['privacy', 'student_private_details', 'shree_conversations', 'rls'],
  privacy: ['privacy', 'rls', 'visibility', 'student_private_details'],
  chat: ['shree_conversations', 'privacy', 'rls', 'history'],
  chats: ['shree_conversations', 'privacy', 'rls', 'history'],
  community: ['community', 'discussions', 'post_kind', 'cross-branch'],
  puchu: ['question', 'discussion', 'community'],
  puchna: ['question', 'discussion', 'community'],
  sawal: ['question', 'discussion', 'community'],
  doubt: ['question', 'discussion', 'community'],
  reply: ['comments', 'reply', 'toggle_helpful', 'toggle_accept'],
  solution: ['toggle_accept', 'accepted', 'comments', 'solution'],
  contributor: ['contributors', 'badges', 'leaderboard', 'attribution'],
  contributors: ['contributors', 'badges', 'leaderboard', 'attribution'],
  badge: ['badges', 'first-contributor', 'knowledge-sharer', 'community-helper', 'top-contributor'],
  badges: ['badges', 'first-contributor', 'knowledge-sharer', 'community-helper', 'top-contributor'],
  kisne: ['contributors', 'uploader', 'attribution'],
  kaun: ['contributors', 'uploader', 'founder'],
  founder: ['founder', 'shivanshu', 'soni', 'ips'],
  shivanshu: ['founder', 'shivanshu', 'soni', 'cybersecurity'],
  size: ['25', 'mb', 'max_document_bytes', '5', '3'],
  mb: ['25', 'mb', 'limit', 'size'],
  format: ['pdf', 'ppt', 'pptx', 'png', 'jpg', 'webp'],
  formats: ['pdf', 'ppt', 'pptx', 'png', 'jpg', 'webp'],
  duplicate: ['duplicate', 'sha256', '409', 'file_sha256'],
  ppt: ['ppt', 'pptx', 'preview', 'download'],
  pptx: ['ppt', 'pptx', 'preview', 'download'],
  bookmark: ['bookmark', 'bookmarks', 'saved'],
  save: ['bookmark', 'bookmarks', 'history'],
  theme: ['theme', 'dark', 'light', 'accent', 'preferences'],
  dark: ['dark', 'theme', 'preferences'],
  avatar: ['avatar', 'photo', 'profile', '3'],
  photo: ['avatar', 'photo', 'profile'],
  admin: ['admin', 'super_admin', 'rbac', 'moderator', 'access'],
  moderator: ['moderator', 'staff', 'moderation'],
  contact: ['contact', 'support', 'limitations', 'form'],
  timetable: ['limitations', 'timetable', 'syllabus', 'announcements'],
  datesheet: ['limitations', 'timetable', 'syllabus', 'exam'],
  exam: ['pyqs', 'limitations', 'syllabus', 'announcements'],
  syllabus: ['syllabus', 'limitations', 'notes', 'resources'],
  marks: ['limitations', 'syllabus'],
  testimonial: ['testimonials', 'homepage', 'limitations'],
  testimonials: ['testimonials', 'homepage', 'limitations'],
  cybersecurity: ['cybersecurity', 'cia', 'linux', 'cryptography', 'cse-cyb'],
  cyber: ['cybersecurity', 'cse-cyb'],
  dsa: ['dsa', 'programming', 'algorithms', 'data'],
  python: ['python', 'programming'],
  cpp: ['c++', 'programming'],
  java: ['java', 'programming'],
  ips: ['ips', 'academy', 'indore', 'ipsa-ies'],
};

const PAGE_SECTION_CATEGORY_BOOST: Partial<Record<ShreePageContext['section'], string[]>> = {
  resources: ['website/resources', 'workflows/search-resources', 'academic/resource-categories'],
  resource_detail: ['workflows/download-resources', 'website/resources', 'policies/resource-guidelines'],
  community: ['website/community', 'workflows/create-discussion', 'troubleshooting/community-errors'],
  discussion_detail: ['workflows/reply-to-discussion', 'website/community', 'troubleshooting/community-errors'],
  contributors: ['website/contributors', 'policies/privacy'],
  contributor_detail: ['website/contributors', 'policies/privacy'],
  upload: ['workflows/upload-resources', 'troubleshooting/resource-upload-errors', 'policies/resource-guidelines'],
  uploads: ['workflows/upload-resources', 'troubleshooting/resource-upload-errors'],
  bookmarks: ['workflows/download-resources', 'authentication/profile'],
  peers: ['authentication/account-support', 'policies/privacy'],
  profile: ['authentication/profile', 'policies/privacy'],
  settings: ['authentication/profile', 'authentication/account-support', 'policies/privacy'],
  auth: ['authentication/login', 'authentication/registration', 'troubleshooting/authentication-errors'],
  onboarding: ['authentication/registration', 'troubleshooting/authentication-errors'],
  founder: ['website/founder', 'website/platform-overview'],
  about: ['website/platform-overview', 'website/homepage'],
  contact: ['website/contact', 'policies/platform-limitations'],
  moderator: ['website/admin-and-moderation', 'policies/resource-guidelines'],
  admin: ['website/admin-and-moderation', 'policies/privacy'],
};

function expandQueryTokens(rawQuery: string): {
  baseTokens: string[];
  expandedTokens: string[];
  queryBigrams: Set<string>;
} {
  const baseTokens = tokenizeKnowledgeText(rawQuery);
  const expanded = new Set<string>(baseTokens);

  for (const tok of baseTokens) {
    const synonyms = QUERY_SYNONYM_MAP[tok];
    if (synonyms) {
      for (const syn of synonyms) {
        expanded.add(syn);
      }
    }
  }

  return {
    baseTokens,
    expandedTokens: Array.from(expanded),
    queryBigrams: buildTokenBigrams(baseTokens),
  };
}

function scoreChunkBm25(
  chunk: ShreeKnowledgeChunk,
  queryTokens: string[],
  baseTokenSet: Set<string>,
  queryBigrams: Set<string>,
  docFreq: Map<string, number>,
  totalChunks: number,
  avgChunkLen: number,
  pageContext?: ShreePageContext | null,
  asksAboutStaffRole?: boolean,
): number {
  const k1 = 1.4;
  const b = 0.65;
  let score = 0;

  for (const tok of queryTokens) {
    const tf = chunk.tokenFreq.get(tok) ?? 0;
    if (tf > 0) {
      const df = docFreq.get(tok) ?? 1;
      const idf = Math.log(1 + (totalChunks - df + 0.5) / (df + 0.5));
      const normTf = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (chunk.tokenCount / avgChunkLen)));
      const directWeight = baseTokenSet.has(tok) ? 1.0 : 0.72;
      score += idf * normTf * directWeight;
    }

    if (chunk.titleTokens.has(tok)) {
      score += baseTokenSet.has(tok) ? 2.4 : 1.3;
    }
    if (chunk.keywordTokens.has(tok)) {
      score += baseTokenSet.has(tok) ? 1.9 : 1.0;
    }
  }

  for (const bg of queryBigrams) {
    if (chunk.bigrams.has(bg)) {
      score += 2.2;
    }
  }

  // Exact route mention boost (e.g. student mentions "/dashboard/upload" or "/community")
  for (const route of chunk.routes) {
    const routeSegment = route.replace(/^\/|\[.*?\]/g, '').trim().toLowerCase();
    if (routeSegment && baseTokenSet.has(routeSegment)) {
      score += 1.4;
    }
  }

  // Contextual page boost
  if (pageContext && score > 0) {
    const boostedDocs = PAGE_SECTION_CATEGORY_BOOST[pageContext.section] ?? [];
    if (boostedDocs.includes(chunk.docId)) {
      score += 2.0;
    }
    if (chunk.routes.some((r) => pageContext.pathname === r || pageContext.pathname.startsWith(`${r}/`))) {
      score += 1.2;
    }
  }

  // Slightly damp staff-only doc unless user explicitly asked about moderator/admin access
  if (chunk.audience === 'staff' && !asksAboutStaffRole) {
    score *= 0.65;
  }

  return score;
}

export async function retrieveRelevantKnowledge(params: {
  query: string;
  pageContext?: ShreePageContext | null;
  maxChunks?: number;
  maxTotalChars?: number;
}): Promise<ShreeRetrievedKnowledgeItem[]> {
  const index = await getShreeKnowledgeIndex();
  if (index.chunks.length === 0) return [];

  const { baseTokens, expandedTokens, queryBigrams } = expandQueryTokens(params.query);
  if (expandedTokens.length === 0) {
    return [];
  }

  const baseTokenSet = new Set(baseTokens);
  const asksAboutStaffRole = /\b(admin|super admin|moderator|moderation|rbac|role|audit log|staff)\b/i.test(
    params.query,
  );

  const scored = index.chunks
    .map((chunk) => ({
      chunk,
      score: scoreChunkBm25(
        chunk,
        expandedTokens,
        baseTokenSet,
        queryBigrams,
        index.docFreq,
        index.chunks.length,
        index.avgChunkLen,
        params.pageContext,
        asksAboutStaffRole,
      ),
    }))
    .filter((entry) => entry.score >= 1.25)
    .sort((a, b) => b.score - a.score);

  const maxChunks = params.maxChunks ?? 4;
  const maxTotalChars = params.maxTotalChars ?? 3400;
  const perDocCount = new Map<string, number>();
  const selected: ShreeRetrievedKnowledgeItem[] = [];
  let accumulatedChars = 0;

  for (const item of scored) {
    if (selected.length >= maxChunks) break;

    const docHits = perDocCount.get(item.chunk.docId) ?? 0;
    if (docHits >= 2) continue;

    const formattedLen = item.chunk.content.length + 120;
    if (selected.length > 0 && accumulatedChars + formattedLen > maxTotalChars) {
      continue;
    }

    perDocCount.set(item.chunk.docId, docHits + 1);
    accumulatedChars += formattedLen;
    selected.push({
      chunkId: item.chunk.chunkId,
      docId: item.chunk.docId,
      docTitle: item.chunk.docTitle,
      sectionHeading: item.chunk.sectionHeading,
      category: item.chunk.category,
      routes: item.chunk.routes,
      lastVerified: item.chunk.lastVerified,
      version: item.chunk.version,
      content: item.chunk.content,
      score: Number(item.score.toFixed(2)),
    });
  }

  return selected;
}
