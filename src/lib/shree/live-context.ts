import { getPlatformStatistics } from '@/data/platform';
import { getAcademicCatalog } from '@/lib/academics';
import { getCommunityFeed } from '@/lib/community';
import { getPublicContributorById, getPublicContributorsLeaderboard } from '@/lib/contributors';
import {
  getMyUploadedResources,
  getResourceCategories,
  getResourceDetailById,
  queryLibraryResources,
} from '@/lib/resources';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { supabaseRestRequest } from '@/lib/supabase/rest';
import type { AuthenticatedContext } from '@/types/auth';
import type { ShreePageContext, ShreeResourceMatch } from '@/types/shree';

export interface ShreeMyUploadStatusItem {
  id: string;
  title: string;
  subjectName: string;
  status: 'pending_review' | 'approved' | 'rejected';
  moderationNotes: string | null;
  createdAt: string;
}

export interface ShreeLiveContributorItem {
  userId: string;
  fullName: string;
  branchName: string | null;
  collegeName: string | null;
  semesterLabel: string | null;
  approvedCount: number;
  helpfulVotes: number;
  totalDownloads: number;
  badges: string[];
}

export interface ShreeLiveDiscussionItem {
  id: string;
  title: string;
  postKind: string;
  branchShortName: string | null;
  semesterLabel: string | null;
  subjectName: string | null;
  replyCount: number;
  isResolved: boolean;
  isCrossBranch: boolean;
}

export interface ShreeLiveAnnouncementItem {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
  isBranchScoped: boolean;
}

export interface ShreeLivePlatformSummary {
  stats: { label: string; value: number }[];
  colleges: { shortName: string; name: string; code: string }[];
  branches: { shortName: string; name: string; code: string }[];
  semesters: { number: number; label: string }[];
  categories: { slug: string; name: string }[];
}

export interface ShreeLiveContextData {
  matchedResources: ShreeResourceMatch[];
  focusedResource: ShreeResourceMatch | null;
  focusedContributor: ShreeLiveContributorItem | null;
  contributors: ShreeLiveContributorItem[];
  myUploads: ShreeMyUploadStatusItem[];
  communityThreads: ShreeLiveDiscussionItem[];
  announcements: ShreeLiveAnnouncementItem[];
  platformSummary: ShreeLivePlatformSummary | null;
  authGates: {
    resourcesRequiresSignIn: boolean;
    uploadStatusRequiresSignIn: boolean;
    communityRequiresSignIn: boolean;
    announcementsRequiresSignIn: boolean;
  };
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const RESOURCE_SEARCH_STOP_WORDS = new Set([
  'find',
  'search',
  'show',
  'give',
  'need',
  'want',
  'help',
  'with',
  'for',
  'the',
  'and',
  'from',
  'this',
  'that',
  'are',
  'you',
  'can',
  'get',
  'some',
  'about',
  'please',
  'karo',
  'chahiye',
  'bhai',
  'dijiye',
  'batao',
  'notes',
  'note',
  'pyq',
  'pyqs',
  'paper',
  'papers',
  'previous',
  'year',
  'years',
  'semester',
  'sem',
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'resource',
  'resources',
  'material',
  'materials',
  'study',
  'branch',
  'subject',
  'mere',
  'mera',
  'meri',
  'apne',
  'mein',
  'hai',
  'what',
  'how',
  'where',
  'who',
  'explain',
  'upload',
  'uploaded',
  'uploader',
  'files',
  'file',
  'pdf',
  'pdfs',
  'manual',
  'manuals',
  'practical',
  'practicals',
  'assignment',
  'assignments',
  'ppt',
  'ppts',
  'kaha',
  'milega',
  'milegi',
  'milenge',
  'mil',
  'sakta',
  'sakte',
]);

const ORDINAL_SEMESTER_MAP: Record<string, number> = {
  first: 1,
  '1st': 1,
  second: 2,
  '2nd': 2,
  third: 3,
  '3rd': 3,
  fourth: 4,
  '4th': 4,
  fifth: 5,
  '5th': 5,
  sixth: 6,
  '6th': 6,
  seventh: 7,
  '7th': 7,
  eighth: 8,
  '8th': 8,
};

function shouldSearchResources(query: string): boolean {
  return /\b(note|notes|pyq|pyqs|previous year|question paper|papers|practical|manual|lab|assignment|ppt|slides|reference|syllabus|semester|sem\s*[1-8]|first sem|second sem|third sem|study material|find|search|resource|resources|dbms|dsa|operating system|computer network|cybersecurity|cyber security|oops|python|java|sql|math|physics|chemistry|electrical|mechanics|bookmark|who uploaded)\b/i.test(
    query,
  );
}

function detectCategorySlug(query: string): string | null {
  const lower = query.toLowerCase();
  if (/\b(pyq|pyqs|previous year|question paper|exam paper)\b/.test(lower)) return 'pyqs';
  if (/\b(practical manual|practical manuals|manual|manuals)\b/.test(lower)) return 'practical-manuals';
  if (/\b(lab|labs|experiment|experiments|practical|practicals)\b/.test(lower)) return 'lab-experiments';
  if (/\b(assignment|assignments)\b/.test(lower)) return 'assignment-solutions';
  if (/\b(ppt|ppts|presentation|slides)\b/.test(lower)) return 'ppts';
  if (/\b(reference|formula)\b/.test(lower)) return 'reference-materials';
  if (/\b(notes|note)\b/.test(lower)) return 'notes';
  return null;
}

function detectSemesterNumber(query: string): number | null {
  const lower = query.toLowerCase();
  const numericMatch = lower.match(/\b(?:semester|sem)\s*[-:]?\s*([1-8])\b/);
  if (numericMatch?.[1]) {
    return Number(numericMatch[1]);
  }

  const ordinalMatch = lower.match(
    /\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th|seventh|7th|eighth|8th)\s*(?:semester|sem)\b/,
  );
  if (ordinalMatch?.[1]) {
    return ORDINAL_SEMESTER_MAP[ordinalMatch[1]] ?? null;
  }

  return null;
}

function extractKeywordTerm(query: string): string {
  const cleaned = query
    .toLowerCase()
    .replace(/[^a-z0-9\s+&-]/g, ' ')
    .split(/\s+/)
    .filter(
      (token) =>
        token.length >= 2 &&
        !RESOURCE_SEARCH_STOP_WORDS.has(token) &&
        !/^[1-8]$/.test(token),
    );
  return cleaned.slice(0, 3).join(' ').trim();
}

function buildEffectiveResourceQuery(
  latestUserMessage: string,
  conversationMessages: { role: 'user' | 'assistant'; content: string }[],
): string {
  // Include up to 2 prior user turns when the current follow-up is short/deictic (e.g. "how about sem 2?")
  if (latestUserMessage.length < 75 && conversationMessages.length > 1) {
    const recentUserTurns = conversationMessages
      .filter((m) => m.role === 'user')
      .slice(-2)
      .map((m) => m.content)
      .join(' ');
    return recentUserTurns;
  }
  return latestUserMessage;
}

function detectRequestedBranchId(
  query: string,
  branches: { id: string; code: string; name: string; shortName: string }[],
): string | undefined {
  const lower = query.toLowerCase();
  if (/\b(cybersecurity|cyber security|cse-cyb|cse cyber|cyb)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'CSE-CYB')?.id;
  }
  if (/\b(ai\s*&?\s*ml|aiml|artificial intelligence|cse-aiml)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'CSE-AIML')?.id;
  }
  if (/\b(data science|cse-ds|cse ds|\bds\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'CSE-DS')?.id;
  }
  if (/\b(chemical|\bche\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'CHE')?.id;
  }
  if (/\b(computer science|\bcse\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'CSE')?.id;
  }
  if (/\b(information technology|\bit\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'IT')?.id;
  }
  if (/\b(electronics|ece|\bec\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'EC')?.id;
  }
  if (/\b(electrical|\bee\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'EE')?.id;
  }
  if (/\b(mechanical|\bme\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'ME')?.id;
  }
  if (/\b(civil|\bce\b)\b/.test(lower)) {
    return branches.find((b) => b.code.toUpperCase() === 'CE')?.id;
  }
  return undefined;
}

function wantsOwnUploadStatus(query: string): boolean {
  return /\b(my upload|my uploads|meri upload|mera upload|not visible|dikhai nahi|dikh nahi|nazar nahi|pending|rejected|approve hua|approval status|moderation status|rejected reason)\b/i.test(
    query,
  );
}

function wantsContributorsInfo(query: string, pageContext?: ShreePageContext | null): boolean {
  if (pageContext?.section === 'contributor_detail' && pageContext.entityId) return true;
  return /\b(contributor|contributors|leaderboard|top uploader|who uploaded|kisne upload|kaun upload|badge|badges|recognition)\b/i.test(
    query,
  );
}

function wantsCommunityInfo(query: string, pageContext?: ShreePageContext | null): boolean {
  if (pageContext?.section === 'community' && /\b(recent|latest|threads|posts|feed|find|show)\b/i.test(query)) {
    return true;
  }
  return /\b(recent discussion|latest discussion|recent post|latest thread|find discussion|community feed|branch discussion|study group post|resource request)\b/i.test(
    query,
  );
}

function wantsAnnouncementsInfo(query: string): boolean {
  return /\b(announcement|announcements|notice|notices|college update|campus update)\b/i.test(query);
}

function wantsPlatformStatsOrCatalog(query: string): boolean {
  return /\b(how many resources|how many students|how many branches|which branches|supported branches|which college|supported college|platform stats|statistics|categories|resource categories|kitni branches)\b/i.test(
    query,
  );
}

export async function gatherShreeLiveContext(params: {
  latestUserMessage: string;
  conversationMessages: { role: 'user' | 'assistant'; content: string }[];
  authCtx: AuthenticatedContext | null;
  pageContext?: ShreePageContext | null;
}): Promise<ShreeLiveContextData> {
  const { latestUserMessage, conversationMessages, authCtx, pageContext } = params;

  const result: ShreeLiveContextData = {
    matchedResources: [],
    focusedResource: null,
    focusedContributor: null,
    contributors: [],
    myUploads: [],
    communityThreads: [],
    announcements: [],
    platformSummary: null,
    authGates: {
      resourcesRequiresSignIn: false,
      uploadStatusRequiresSignIn: false,
      communityRequiresSignIn: false,
      announcementsRequiresSignIn: false,
    },
  };

  if (!isSupabaseConfigured()) {
    return result;
  }

  const combinedResourceQuery = buildEffectiveResourceQuery(
    latestUserMessage,
    conversationMessages,
  );

  const tasks: Promise<void>[] = [];

  // 1. Focused resource when signed-in student opens SHREE on /resources/[id]
  if (
    pageContext?.section === 'resource_detail' &&
    pageContext.entityId &&
    UUID_REGEX.test(pageContext.entityId)
  ) {
    if (!authCtx) {
      result.authGates.resourcesRequiresSignIn = true;
    } else {
      const resourceId = pageContext.entityId;
      tasks.push(
        getResourceDetailById(resourceId, authCtx)
          .then((detail) => {
            if (!detail || detail.resource.status !== 'approved') return;
            const r = detail.resource;
            result.focusedResource = {
              id: r.id,
              title: r.title,
              subjectName: r.subjectName,
              categoryName: r.categoryName,
              branchShortName: r.branchShortName,
              semesterLabel: r.semesterLabel,
              downloadCount: r.downloadCount,
              helpfulCount: r.helpfulCount,
              contributorName: r.contributorName,
            };
          })
          .catch(() => {
            // Graceful non-fatal miss
          }),
      );
    }
  }

  // 2. Approved library resource search (strictly login-only)
  if (shouldSearchResources(combinedResourceQuery)) {
    if (!authCtx) {
      result.authGates.resourcesRequiresSignIn = true;
    } else {
      tasks.push(
        (async () => {
          try {
            const lower = combinedResourceQuery.toLowerCase();
            const wantsPersonalCohort = /\b(my|meri|mera|mere|apne)\b/.test(lower);
            const explicitSemNum = detectSemesterNumber(lower);
            const categorySlug = detectCategorySlug(lower);
            const keyword = extractKeywordTerm(lower);

            const [categories, catalog] = await Promise.all([
              categorySlug ? getResourceCategories() : Promise.resolve([]),
              getAcademicCatalog(),
            ]);

            const categoryId = categorySlug
              ? categories.find((c) => c.slug === categorySlug)?.id
              : undefined;
            const semesterRow = explicitSemNum
              ? catalog.semesters.find((s) => s.number === explicitSemNum)
              : undefined;
            const explicitBranchId = detectRequestedBranchId(lower, catalog.branches);

            const branchId = explicitBranchId
              ? explicitBranchId
              : wantsPersonalCohort
                ? authCtx.branch.id
                : undefined;
            const semesterId = semesterRow
              ? String(semesterRow.id)
              : wantsPersonalCohort
                ? String(authCtx.semester.id)
                : undefined;
            const collegeId = wantsPersonalCohort ? authCtx.college.id : undefined;

            let items = await queryLibraryResources(authCtx, {
              collegeId,
              branchId,
              semesterId,
              categoryId: categoryId ? String(categoryId) : undefined,
              q: keyword || undefined,
              sort: 'downloads',
            });

            if (items.length === 0 && (keyword || categoryId || semesterId)) {
              items = await queryLibraryResources(authCtx, {
                branchId: explicitBranchId ?? authCtx.branch.id,
                semesterId,
                categoryId: categoryId ? String(categoryId) : undefined,
                q: keyword || undefined,
                sort: 'downloads',
              });
            }

            if (items.length === 0 && keyword) {
              items = await queryLibraryResources(authCtx, {
                q: keyword,
                sort: 'downloads',
              });
            }

            if (items.length === 0 && wantsPersonalCohort) {
              items = await queryLibraryResources(authCtx, {
                branchId: authCtx.branch.id,
                sort: 'latest',
              });
            }

            result.matchedResources = items.slice(0, 5).map((r) => ({
              id: r.id,
              title: r.title,
              subjectName: r.subjectName,
              categoryName: r.categoryName,
              branchShortName: r.branchShortName,
              semesterLabel: r.semesterLabel,
              downloadCount: r.downloadCount,
              helpfulCount: r.helpfulCount,
              contributorName: r.contributorName,
            }));
          } catch {
            // Graceful miss on transient query issues
          }
        })(),
      );
    }
  }

  // 3. Authenticated student's own upload moderation status (strictly owner-only)
  if (wantsOwnUploadStatus(latestUserMessage)) {
    if (!authCtx) {
      result.authGates.uploadStatusRequiresSignIn = true;
    } else {
      tasks.push(
        getMyUploadedResources(authCtx)
          .then((uploads) => {
            result.myUploads = uploads.slice(0, 5).map((u) => ({
              id: u.id,
              title: u.title,
              subjectName: u.subjectName,
              status: u.status,
              moderationNotes: u.moderationNotes,
              createdAt: u.createdAt,
            }));
          })
          .catch(() => {
            // Ignore non-fatal error
          }),
      );
    }
  }

  // 4. Public contributors & privacy-safe profile attribution
  if (wantsContributorsInfo(latestUserMessage, pageContext)) {
    if (
      pageContext?.section === 'contributor_detail' &&
      pageContext.entityId &&
      UUID_REGEX.test(pageContext.entityId)
    ) {
      const contributorId = pageContext.entityId;
      tasks.push(
        getPublicContributorById(contributorId)
          .then((detail) => {
            if (!detail) return;
            result.focusedContributor = {
              userId: detail.profile.userId,
              fullName: detail.profile.fullName,
              branchName: detail.profile.branchName,
              collegeName: detail.profile.collegeName,
              semesterLabel: detail.profile.semesterLabel,
              approvedCount: detail.profile.approvedCount,
              helpfulVotes: detail.profile.helpfulVotes,
              totalDownloads: detail.profile.totalDownloads,
              badges: detail.profile.badgeSlugs,
            };
          })
          .catch(() => {
            // Non-fatal
          }),
      );
    }

    tasks.push(
      getPublicContributorsLeaderboard({ sort: 'approved', limit: 5 })
        .then((list) => {
          result.contributors = list.map((c) => ({
            userId: c.userId,
            fullName: c.fullName,
            branchName: c.branchName,
            collegeName: c.collegeName,
            semesterLabel: c.semesterLabel,
            approvedCount: c.approvedCount,
            helpfulVotes: c.helpfulVotes,
            totalDownloads: c.totalDownloads,
            badges: c.badgeSlugs,
          }));
        })
        .catch(() => {
          // Non-fatal
        }),
    );
  }

  // 5. Authenticated community discussions (RLS: zero anon access)
  if (wantsCommunityInfo(latestUserMessage, pageContext)) {
    if (!authCtx) {
      result.authGates.communityRequiresSignIn = true;
    } else {
      tasks.push(
        getCommunityFeed(authCtx, {
          scope: 'all',
          q: extractKeywordTerm(latestUserMessage) || undefined,
          limit: 4,
        })
          .then((threads) => {
            result.communityThreads = threads.slice(0, 4).map((t) => ({
              id: t.id,
              title: t.title,
              postKind: t.postKind,
              branchShortName: t.branchShortName,
              semesterLabel: t.semesterLabel,
              subjectName: t.subjectName,
              replyCount: t.replyCount,
              isResolved: t.isResolved,
              isCrossBranch: t.isCrossBranch,
            }));
          })
          .catch(() => {
            // Non-fatal
          }),
      );
    }
  }

  // 6. Authenticated college/branch announcements (RLS: zero anon access)
  if (wantsAnnouncementsInfo(latestUserMessage)) {
    if (!authCtx) {
      result.authGates.announcementsRequiresSignIn = true;
    } else {
      const collegeId = encodeURIComponent(authCtx.college.id);
      const branchId = encodeURIComponent(authCtx.branch.id);
      tasks.push(
        supabaseRestRequest<
          {
            id: string;
            title: string;
            body: string;
            branch_id: string | null;
            published_at: string;
          }[]
        >(
          `/announcements?is_published=eq.true&college_id=eq.${collegeId}&or=(branch_id.eq.${branchId},branch_id.is.null)&order=published_at.desc&limit=4&select=id,title,body,branch_id,published_at`,
          { accessToken: authCtx.accessToken },
        )
          .then((res) => {
            result.announcements = (res.data ?? []).map((row) => ({
              id: row.id,
              title: row.title,
              body: row.body.slice(0, 260),
              publishedAt: row.published_at,
              isBranchScoped: Boolean(row.branch_id),
            }));
          })
          .catch(() => {
            // Non-fatal
          }),
      );
    }
  }

  // 7. Public platform stats, colleges, branches, semesters & categories
  if (wantsPlatformStatsOrCatalog(latestUserMessage)) {
    tasks.push(
      Promise.all([getPlatformStatistics(), getAcademicCatalog(), getResourceCategories()])
        .then(([stats, catalog, categories]) => {
          result.platformSummary = {
            stats: stats.map((s) => ({ label: s.label, value: s.value })),
            colleges: catalog.colleges.map((c) => ({
              shortName: c.shortName,
              name: c.name,
              code: c.code,
            })),
            branches: catalog.branches.map((b) => ({
              shortName: b.shortName,
              name: b.name,
              code: b.code,
            })),
            semesters: catalog.semesters.map((s) => ({
              number: s.number,
              label: s.label,
            })),
            categories: categories.map((c) => ({
              slug: c.slug,
              name: c.name,
            })),
          };
        })
        .catch(() => {
          // Non-fatal
        }),
    );
  }

  await Promise.all(tasks);

  // Deduplicate focused resource from matchedResources if both matched the same ID
  if (
    result.focusedResource &&
    !result.matchedResources.some((m) => m.id === result.focusedResource?.id)
  ) {
    result.matchedResources = [result.focusedResource, ...result.matchedResources].slice(0, 5);
  }

  return result;
}
