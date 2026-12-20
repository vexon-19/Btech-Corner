import fs from 'node:fs/promises';
import path from 'node:path';

export interface ShreeKnowledgeDocMeta {
  id: string;
  title: string;
  category: string;
  audience: string;
  routes: string[];
  lastVerified: string;
  version: string;
  keywords: string[];
  relativePath: string;
}

export interface ShreeKnowledgeChunk {
  chunkId: string;
  docId: string;
  docTitle: string;
  sectionHeading: string;
  category: string;
  audience: string;
  routes: string[];
  lastVerified: string;
  version: string;
  keywords: string[];
  content: string;
  tokenFreq: Map<string, number>;
  tokenCount: number;
  titleTokens: Set<string>;
  keywordTokens: Set<string>;
  bigrams: Set<string>;
}

export interface ShreeKnowledgeIndex {
  docs: ShreeKnowledgeDocMeta[];
  chunks: ShreeKnowledgeChunk[];
  docFreq: Map<string, number>;
  avgChunkLen: number;
  loadedAtMs: number;
}

const TOKEN_SPLIT_RE = /[^a-z0-9_/+.-]+/g;

export const RETRIEVAL_STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'do',
  'for',
  'from',
  'get',
  'had',
  'has',
  'have',
  'how',
  'i',
  'in',
  'into',
  'is',
  'it',
  'its',
  'me',
  'my',
  'of',
  'on',
  'or',
  'our',
  'please',
  'so',
  'that',
  'the',
  'their',
  'them',
  'there',
  'these',
  'they',
  'this',
  'to',
  'us',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'you',
  'your',
  'hai',
  'hain',
  'ho',
  'aur',
  'ko',
  'ka',
  'ki',
  'ke',
  'se',
  'par',
  'mein',
  'pe',
  'kya',
  'karo',
  'kare',
  'karna',
  'chahiye',
  'bhai',
  'dijiye',
  'batao',
  'bataiye',
  'mujhe',
  'mera',
  'meri',
  'mere',
  'apna',
  'apne',
]);

export function tokenizeKnowledgeText(raw: string): string[] {
  const parts = raw
    .toLowerCase()
    .replace(/[`'"*()[\]{}]/g, ' ')
    .split(TOKEN_SPLIT_RE)
    .map((t) => t.replace(/^[./-]+|[./-]+$/g, ''))
    .filter(Boolean);

  const tokens: string[] = [];
  for (const part of parts) {
    if (part.includes('-')) {
      for (const sub of part.split('-')) {
        const cleanSub = sub.trim();
        if (cleanSub.length >= 2 && !RETRIEVAL_STOP_WORDS.has(cleanSub)) {
          tokens.push(cleanSub);
        }
      }
    }
    if (part.length >= 2 && !RETRIEVAL_STOP_WORDS.has(part)) {
      tokens.push(part);
    }
  }

  return tokens;
}

export function buildTokenBigrams(tokens: string[]): Set<string> {
  const bigrams = new Set<string>();
  for (let i = 0; i < tokens.length - 1; i += 1) {
    bigrams.add(`${tokens[i]} ${tokens[i + 1]}`);
  }
  return bigrams;
}

function parseCsvField(rawValue: string): string[] {
  return rawValue
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

function parseFrontmatter(rawContent: string, relativePath: string): {
  meta: ShreeKnowledgeDocMeta;
  body: string;
} {
  const clean = rawContent.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const defaultId = relativePath.replace(/\\/g, '/').replace(/\.md$/i, '');

  const defaults: ShreeKnowledgeDocMeta = {
    id: defaultId,
    title: path.basename(defaultId),
    category: defaultId.split('/')[0] || 'website',
    audience: 'all',
    routes: [],
    lastVerified: '2026-12-16',
    version: '1.0.0',
    keywords: [],
    relativePath: relativePath.replace(/\\/g, '/'),
  };

  if (!clean.startsWith('---\n')) {
    return { meta: defaults, body: clean };
  }

  const endIdx = clean.indexOf('\n---\n', 4);
  if (endIdx === -1) {
    return { meta: defaults, body: clean };
  }

  const headerLines = clean.slice(4, endIdx).split('\n');
  const body = clean.slice(endIdx + 5).trim();
  const meta: ShreeKnowledgeDocMeta = { ...defaults };

  for (const line of headerLines) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (!val) continue;

    switch (key) {
      case 'id':
        meta.id = val;
        break;
      case 'title':
        meta.title = val;
        break;
      case 'category':
        meta.category = val;
        break;
      case 'audience':
        meta.audience = val;
        break;
      case 'routes':
        meta.routes = parseCsvField(val);
        break;
      case 'last_verified':
        meta.lastVerified = val;
        break;
      case 'version':
        meta.version = val;
        break;
      case 'keywords':
        meta.keywords = parseCsvField(val);
        break;
      default:
        break;
    }
  }

  return { meta, body };
}

function splitMarkdownSections(body: string, docTitle: string): { heading: string; content: string }[] {
  const lines = body.split('\n');
  const sections: { heading: string; content: string }[] = [];

  let currentHeading = docTitle;
  let currentLines: string[] = [];

  const flush = () => {
    const text = currentLines.join('\n').trim();
    if (text.length >= 24) {
      sections.push({ heading: currentHeading, content: text });
    }
    currentLines = [];
  };

  for (const line of lines) {
    if (line.startsWith('## ')) {
      flush();
      currentHeading = line.slice(3).trim() || docTitle;
      currentLines.push(line);
      continue;
    }
    currentLines.push(line);
  }
  flush();

  if (sections.length === 0 && body.trim()) {
    sections.push({ heading: docTitle, content: body.trim() });
  }

  return sections;
}

async function collectMarkdownFiles(dirPath: string): Promise<string[]> {
  let entries: import('node:fs').Dirent[];
  try {
    entries = await fs.readdir(dirPath, { withFileTypes: true });
  } catch {
    return [];
  }

  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = await collectMarkdownFiles(full);
      files.push(...nested);
    } else if (
      entry.isFile() &&
      entry.name.toLowerCase().endsWith('.md') &&
      entry.name.toLowerCase() !== 'readme.md'
    ) {
      files.push(full);
    }
  }
  return files;
}

let cachedIndex: ShreeKnowledgeIndex | null = null;
const DEV_CACHE_TTL_MS = 15_000;

export function resetShreeKnowledgeCache(): void {
  cachedIndex = null;
}

export async function getShreeKnowledgeIndex(): Promise<ShreeKnowledgeIndex> {
  if (
    cachedIndex &&
    (process.env.NODE_ENV === 'production' ||
      Date.now() - cachedIndex.loadedAtMs < DEV_CACHE_TTL_MS)
  ) {
    return cachedIndex;
  }

  const knowledgeRoot = path.join(process.cwd(), 'knowledge');
  const files = await collectMarkdownFiles(knowledgeRoot);
  files.sort();

  const docs: ShreeKnowledgeDocMeta[] = [];
  const chunks: ShreeKnowledgeChunk[] = [];
  const docFreq = new Map<string, number>();

  for (const filePath of files) {
    const rel = path.relative(knowledgeRoot, filePath);
    const raw = await fs.readFile(filePath, 'utf8');
    const { meta, body } = parseFrontmatter(raw, rel);
    docs.push(meta);

    const sections = splitMarkdownSections(body, meta.title);
    const keywordTokens = new Set(tokenizeKnowledgeText(meta.keywords.join(' ')));

    sections.forEach((sec, idx) => {
      const combinedText = `${meta.title}\n${sec.heading}\n${meta.keywords.join(' ')}\n${meta.routes.join(' ')}\n${sec.content}`;
      const tokens = tokenizeKnowledgeText(combinedText);
      const tokenFreq = new Map<string, number>();

      for (const tok of tokens) {
        tokenFreq.set(tok, (tokenFreq.get(tok) ?? 0) + 1);
      }
      for (const uniqueTok of tokenFreq.keys()) {
        docFreq.set(uniqueTok, (docFreq.get(uniqueTok) ?? 0) + 1);
      }

      const titleTokens = new Set(tokenizeKnowledgeText(`${meta.title} ${sec.heading}`));
      const bodyTokensForBigrams = tokenizeKnowledgeText(`${meta.title} ${sec.heading} ${sec.content}`);

      chunks.push({
        chunkId: `${meta.id}#${idx}`,
        docId: meta.id,
        docTitle: meta.title,
        sectionHeading: sec.heading,
        category: meta.category,
        audience: meta.audience,
        routes: meta.routes,
        lastVerified: meta.lastVerified,
        version: meta.version,
        keywords: meta.keywords,
        content: sec.content,
        tokenFreq,
        tokenCount: Math.max(1, tokens.length),
        titleTokens,
        keywordTokens,
        bigrams: buildTokenBigrams(bodyTokensForBigrams),
      });
    });
  }

  const totalLen = chunks.reduce((acc, c) => acc + c.tokenCount, 0);
  cachedIndex = {
    docs,
    chunks,
    docFreq,
    avgChunkLen: chunks.length > 0 ? totalLen / chunks.length : 1,
    loadedAtMs: Date.now(),
  };

  return cachedIndex;
}
