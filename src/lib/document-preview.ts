import JSZip from 'jszip';
import { XMLParser } from 'fast-xml-parser';
import mammoth from 'mammoth';
import ExcelJS from 'exceljs';
import sanitizeHtml from 'sanitize-html';
import type {
  DocumentPreviewPayload,
  PptxElement,
  PptxParagraph,
  PptxSlidePreview,
  PptxTableCell,
  PptxTextRun,
  SpreadsheetSheetPreview,
} from '@/types/preview';

const MAX_PREVIEW_PARSE_BYTES = 20 * 1024 * 1024; // 20 MB server parse safety limit
const MAX_PPTX_SLIDES = 80;
const MAX_EMBEDDED_IMAGE_BYTES = 3 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 18 * 1024 * 1024;
const MAX_SPREADSHEET_SHEETS = 15;
const MAX_XLSX_ROWS = 200;
const MAX_CSV_ROWS = 500;
const MAX_SHEET_COLS = 40;
const MAX_TEXT_BYTES = 200 * 1024;
const EMU_PER_POINT = 12700;

export type DetectedDocFormat =
  | 'pdf'
  | 'image'
  | 'pptx'
  | 'ppt'
  | 'docx'
  | 'doc'
  | 'xlsx'
  | 'xls'
  | 'txt'
  | 'csv'
  | 'unknown';

export function detectDocumentFormat(mimeType: string, filePath?: string | null): DetectedDocFormat {
  const mime = (mimeType || '').toLowerCase().split(';')[0].trim();
  const ext = (filePath || '').toLowerCase().split('?')[0].split('.').pop() || '';

  if (mime === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (mime.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp'].includes(ext)) return 'image';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
    ext === 'pptx'
  ) {
    return 'pptx';
  }
  if (mime === 'application/vnd.ms-powerpoint' || ext === 'ppt') return 'ppt';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    ext === 'docx'
  ) {
    return 'docx';
  }
  if (mime === 'application/msword' || ext === 'doc') return 'doc';
  if (
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    ext === 'xlsx'
  ) {
    return 'xlsx';
  }
  if (mime === 'application/vnd.ms-excel' && ext !== 'csv') return 'xls';
  if (ext === 'xls') return 'xls';
  if (mime === 'text/csv' || mime === 'application/csv' || ext === 'csv') return 'csv';
  if (mime === 'text/plain' || ext === 'txt') return 'txt';
  return 'unknown';
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

function asObj(val: unknown): Record<string, unknown> | null {
  return val && typeof val === 'object' && !Array.isArray(val)
    ? (val as Record<string, unknown>)
    : null;
}

function resolveZipTarget(baseDir: string, target: string): string {
  const clean = target.replace(/\\/g, '/');
  if (clean.startsWith('/')) return clean.replace(/^\/+/, '');
  const parts = (baseDir ? `${baseDir}/${clean}` : clean).split('/');
  const out: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

function normalizeHex(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 6) return `#${clean.toUpperCase()}`;
  if (clean.length === 8) return `#${clean.slice(2).toUpperCase()}`;
  return null;
}

function extractColorFromNode(
  node: unknown,
  themeColors: Record<string, string>,
): string | null {
  const obj = asObj(node);
  if (!obj) return null;

  const srgb = asObj(obj['a:srgbClr']);
  if (srgb) return normalizeHex(srgb['@_val']);

  const scheme = asObj(obj['a:schemeClr']);
  if (scheme && typeof scheme['@_val'] === 'string') {
    const key = scheme['@_val'];
    const alias =
      key === 'tx1'
        ? 'dk1'
        : key === 'tx2'
          ? 'dk2'
          : key === 'bg1'
            ? 'lt1'
            : key === 'bg2'
              ? 'lt2'
              : key;
    return themeColors[alias] ?? themeColors[key] ?? null;
  }

  const sysClr = asObj(obj['a:sysClr']);
  if (sysClr) return normalizeHex(sysClr['@_lastClr'] ?? sysClr['@_val']);

  const prstClr = asObj(obj['a:prstClr']);
  if (prstClr && typeof prstClr['@_val'] === 'string') {
    const presetMap: Record<string, string> = {
      black: '#000000',
      white: '#FFFFFF',
      red: '#DC2626',
      blue: '#2563EB',
      green: '#16A34A',
      yellow: '#EAB308',
      gray: '#6B7280',
      darkBlue: '#1E3A8A',
    };
    return presetMap[prstClr['@_val']] ?? null;
  }
  return null;
}

function imageMimeFromPath(path: string): string | null {
  const ext = path.toLowerCase().split('.').pop() || '';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'gif') return 'image/gif';
  if (ext === 'webp') return 'image/webp';
  return null;
}

function parseXml(xmlText: string): Record<string, unknown> {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '@_',
    parseTagValue: false,
    trimValues: false,
    processEntities: false,
  });
  return parser.parse(xmlText) as Record<string, unknown>;
}

function extractParagraphsFromTxBody(
  txBody: Record<string, unknown> | null,
  themeColors: Record<string, string>,
): PptxParagraph[] {
  if (!txBody) return [];
  const rawParas = asArray(txBody['a:p']);
  const paragraphs: PptxParagraph[] = [];

  for (const rawP of rawParas) {
    const pObj = asObj(rawP);
    if (!pObj) continue;

    const pPr = asObj(pObj['a:pPr']);
    const algn = typeof pPr?.['@_algn'] === 'string' ? pPr['@_algn'] : undefined;
    const align: PptxParagraph['align'] =
      algn === 'ctr'
        ? 'center'
        : algn === 'r'
          ? 'right'
          : algn === 'just'
            ? 'justify'
            : 'left';

    const levelRaw = pPr?.['@_lvl'];
    const level = typeof levelRaw === 'string' ? Math.min(4, Math.max(0, Number(levelRaw) || 0)) : 0;

    let bullet: string | null = null;
    if (pPr) {
      if (pPr['a:buNone'] !== undefined) {
        bullet = null;
      } else if (asObj(pPr['a:buChar']) && typeof asObj(pPr['a:buChar'])?.['@_char'] === 'string') {
        bullet = String(asObj(pPr['a:buChar'])?.['@_char']);
      } else if (pPr['a:buAutoNum'] !== undefined) {
        bullet = '•';
      }
    }

    const runs: PptxTextRun[] = [];
    for (const rawR of asArray(pObj['a:r'])) {
      const rObj = asObj(rawR);
      if (!rObj) continue;
      const textVal = rObj['a:t'];
      const text =
        typeof textVal === 'string'
          ? textVal
          : typeof textVal === 'number'
            ? String(textVal)
            : '';
      if (!text) continue;

      const rPr = asObj(rObj['a:rPr']);
      const szNum = rPr?.['@_sz'] !== undefined ? Number(rPr['@_sz']) : NaN;
      const fontSizePt = Number.isFinite(szNum) && szNum > 0 ? szNum / 100 : undefined;
      const bold = rPr?.['@_b'] === '1' || rPr?.['@_b'] === 'true';
      const italic = rPr?.['@_i'] === '1' || rPr?.['@_i'] === 'true';
      const underline = typeof rPr?.['@_u'] === 'string' && rPr['@_u'] !== 'none';
      const color = extractColorFromNode(rPr?.['a:solidFill'], themeColors) ?? undefined;

      runs.push({ text, bold, italic, underline, color, fontSizePt });
    }

    // Handle direct field text (<a:fld>, e.g., slide number)
    for (const rawFld of asArray(pObj['a:fld'])) {
      const fldObj = asObj(rawFld);
      if (!fldObj) continue;
      const t = fldObj['a:t'];
      if (typeof t === 'string' && t) {
        const rPr = asObj(fldObj['a:rPr']);
        runs.push({
          text: t,
          color: extractColorFromNode(rPr?.['a:solidFill'], themeColors) ?? undefined,
        });
      }
    }

    if (runs.length > 0) {
      paragraphs.push({ align, bullet, level, runs });
    }
  }

  return paragraphs;
}

function extractRect(
  xfrm: Record<string, unknown> | null,
  slideW: number,
  slideH: number,
): { xPct: number; yPct: number; wPct: number; hPct: number } | null {
  if (!xfrm || slideW <= 0 || slideH <= 0) return null;
  const off = asObj(xfrm['a:off']);
  const ext = asObj(xfrm['a:ext']);
  if (!off || !ext) return null;

  const x = Number(off['@_x']);
  const y = Number(off['@_y']);
  const cx = Number(ext['@_cx']);
  const cy = Number(ext['@_cy']);
  if (![x, y, cx, cy].every(Number.isFinite) || cx <= 0 || cy <= 0) return null;

  return {
    xPct: Math.max(-5, Math.min(100, (x / slideW) * 100)),
    yPct: Math.max(-5, Math.min(100, (y / slideH) * 100)),
    wPct: Math.max(1, Math.min(105, (cx / slideW) * 100)),
    hPct: Math.max(1, Math.min(105, (cy / slideH) * 100)),
  };
}

function extractBackgroundCss(
  bgNode: unknown,
  themeColors: Record<string, string>,
): string | null {
  const bg = asObj(bgNode);
  if (!bg) return null;
  const bgPr = asObj(bg['p:bgPr']);
  if (!bgPr) return null;

  const solid = extractColorFromNode(bgPr['a:solidFill'], themeColors);
  if (solid) return solid;

  const grad = asObj(bgPr['a:gradFill']);
  if (grad) {
    const gsLst = asObj(grad['a:gsLst']);
    const stops = asArray(gsLst?.['a:gs'])
      .map((s) => {
        const sObj = asObj(s);
        const col = extractColorFromNode(sObj, themeColors);
        const pos = Number(sObj?.['@_pos']);
        if (!col) return null;
        return Number.isFinite(pos) ? `${col} ${Math.round(pos / 1000)}%` : col;
      })
      .filter((v): v is string => Boolean(v));
    if (stops.length >= 2) {
      return `linear-gradient(135deg, ${stops.join(', ')})`;
    }
    if (stops.length === 1) return stops[0].split(' ')[0];
  }
  return null;
}

async function parseRelsMap(zip: JSZip, relsPath: string): Promise<Map<string, { target: string; type: string }>> {
  const map = new Map<string, { target: string; type: string }>();
  const file = zip.file(relsPath);
  if (!file) return map;
  const xml = await file.async('string');
  const parsed = parseXml(xml);
  const rels = asObj(parsed['Relationships']);
  for (const r of asArray(rels?.['Relationship'])) {
    const rObj = asObj(r);
    const id = typeof rObj?.['@_Id'] === 'string' ? rObj['@_Id'] : '';
    const target = typeof rObj?.['@_Target'] === 'string' ? rObj['@_Target'] : '';
    const type = typeof rObj?.['@_Type'] === 'string' ? rObj['@_Type'] : '';
    if (id && target) map.set(id, { target, type });
  }
  return map;
}

async function parsePptxPreview(buffer: Buffer): Promise<DocumentPreviewPayload> {
  const warnings: string[] = [];
  if (buffer.length > MAX_PREVIEW_PARSE_BYTES) {
    throw new Error('FILE_TOO_LARGE_FOR_PREVIEW');
  }

  const zip = await JSZip.loadAsync(buffer);
  const presFile = zip.file('ppt/presentation.xml');
  if (!presFile) {
    throw new Error('Invalid PowerPoint (.pptx) package: missing presentation.xml');
  }

  const presXml = parseXml(await presFile.async('string'));
  const presRoot = asObj(presXml['p:presentation']);
  const sldSz = asObj(presRoot?.['p:sldSz']);
  const slideW = Number(sldSz?.['@_cx']) || 12192000; // Default widescreen 16:9 EMU
  const slideH = Number(sldSz?.['@_cy']) || 6858000;

  // Theme color map
  const themeColors: Record<string, string> = {
    dk1: '#111827',
    lt1: '#FFFFFF',
    dk2: '#1F2937',
    lt2: '#F3F4F6',
    accent1: '#2563EB',
    accent2: '#4F46E5',
    accent3: '#0EA5E9',
    accent4: '#10B981',
    accent5: '#F59E0B',
    accent6: '#EF4444',
  };
  const themeFile = zip.file('ppt/theme/theme1.xml');
  if (themeFile) {
    try {
      const themeXml = parseXml(await themeFile.async('string'));
      const clrScheme = asObj(
        asObj(asObj(themeXml['a:theme'])?.['a:themeElements'])?.['a:clrScheme'],
      );
      if (clrScheme) {
        for (const [k, v] of Object.entries(clrScheme)) {
          if (k.startsWith('@_')) continue;
          const col = extractColorFromNode(v, themeColors);
          if (col) themeColors[k] = col;
        }
      }
    } catch {
      warnings.push('Theme colors could not be fully parsed; using safe defaults.');
    }
  }

  const presRels = await parseRelsMap(zip, 'ppt/_rels/presentation.xml.rels');
  const sldIdLst = asObj(presRoot?.['p:sldIdLst']);
  const orderedSlidePaths: string[] = [];

  for (const sldId of asArray(sldIdLst?.['p:sldId'])) {
    const obj = asObj(sldId);
    const rId = typeof obj?.['@_r:id'] === 'string' ? obj['@_r:id'] : '';
    const rel = presRels.get(rId);
    if (rel) {
      orderedSlidePaths.push(resolveZipTarget('ppt', rel.target));
    }
  }

  // Fallback if sldIdLst lacked relationships
  if (orderedSlidePaths.length === 0) {
    const discovered = Object.keys(zip.files)
      .filter((k) => /^ppt\/slides\/slide\d+\.xml$/i.test(k))
      .sort((a, b) => {
        const na = Number(a.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        const nb = Number(b.match(/slide(\d+)\.xml/i)?.[1] ?? 0);
        return na - nb;
      });
    orderedSlidePaths.push(...discovered);
  }

  const truncated = orderedSlidePaths.length > MAX_PPTX_SLIDES;
  const slidePaths = orderedSlidePaths.slice(0, MAX_PPTX_SLIDES);
  const slides: PptxSlidePreview[] = [];
  let totalImageBytes = 0;

  for (let i = 0; i < slidePaths.length; i++) {
    const slidePath = slidePaths[i];
    const slideFile = zip.file(slidePath);
    if (!slideFile) continue;

    const slideXml = parseXml(await slideFile.async('string'));
    const sldRoot = asObj(slideXml['p:sld']);
    const cSld = asObj(sldRoot?.['p:cSld']);
    const spTree = asObj(cSld?.['p:spTree']);

    const slideDir = slidePath.split('/').slice(0, -1).join('/');
    const slideFileName = slidePath.split('/').pop() || '';
    const slideRels = await parseRelsMap(zip, `${slideDir}/_rels/${slideFileName}.rels`);

    // Check slide background, falling back to layout background or crisp white
    let backgroundCss = extractBackgroundCss(cSld?.['p:bg'], themeColors);
    if (!backgroundCss) {
      for (const rel of slideRels.values()) {
        if (rel.type.includes('slideLayout')) {
          const layoutPath = resolveZipTarget(slideDir, rel.target);
          const layoutFile = zip.file(layoutPath);
          if (layoutFile) {
            try {
              const layoutXml = parseXml(await layoutFile.async('string'));
              const layoutCsld = asObj(asObj(layoutXml['p:sldLayout'])?.['p:cSld']);
              backgroundCss = extractBackgroundCss(layoutCsld?.['p:bg'], themeColors);
            } catch {
              // Ignore layout parse failure
            }
          }
          break;
        }
      }
    }
    if (!backgroundCss) backgroundCss = '#FFFFFF';

    const elements: PptxElement[] = [];

    const parseTree = async (tree: Record<string, unknown> | null) => {
      if (!tree) return;

      // Shapes & text boxes
      for (const rawSp of asArray(tree['p:sp'])) {
        const sp = asObj(rawSp);
        if (!sp) continue;
        const spPr = asObj(sp['p:spPr']);
        const rect = extractRect(asObj(spPr?.['a:xfrm']), slideW, slideH);
        const paragraphs = extractParagraphsFromTxBody(asObj(sp['p:txBody']), themeColors);
        const fillColor = extractColorFromNode(spPr?.['a:solidFill'], themeColors);
        const ln = asObj(spPr?.['a:ln']);
        const borderColor = extractColorFromNode(ln?.['a:solidFill'], themeColors);

        if (!rect) continue;
        if (paragraphs.length === 0 && !fillColor && !borderColor) continue;

        const bodyPr = asObj(asObj(sp['p:txBody'])?.['a:bodyPr']);
        const anchor = bodyPr?.['@_anchor'];
        const verticalAlign: 'top' | 'middle' | 'bottom' =
          anchor === 'ctr' ? 'middle' : anchor === 'b' ? 'bottom' : 'top';

        elements.push({
          type: 'text',
          ...rect,
          fillColor,
          borderColor,
          verticalAlign,
          paragraphs,
        });
      }

      // Pictures
      for (const rawPic of asArray(tree['p:pic'])) {
        const pic = asObj(rawPic);
        if (!pic) continue;
        const spPr = asObj(pic['p:spPr']);
        const rect = extractRect(asObj(spPr?.['a:xfrm']), slideW, slideH);
        const blipFill = asObj(pic['p:blipFill']);
        const blip = asObj(blipFill?.['a:blip']);
        const rId = typeof blip?.['@_r:embed'] === 'string' ? blip['@_r:embed'] : '';
        if (!rect || !rId) continue;

        const rel = slideRels.get(rId);
        if (!rel) continue;
        const mediaPath = resolveZipTarget(slideDir, rel.target);
        const imgMime = imageMimeFromPath(mediaPath);
        if (!imgMime) continue;

        const mediaFile = zip.file(mediaPath);
        if (!mediaFile) continue;

        const imgBuf = await mediaFile.async('nodebuffer');
        if (
          imgBuf.length > MAX_EMBEDDED_IMAGE_BYTES ||
          totalImageBytes + imgBuf.length > MAX_TOTAL_IMAGE_BYTES
        ) {
          warnings.push('One or more oversized slide images were skipped to preserve memory.');
          continue;
        }
        totalImageBytes += imgBuf.length;

        const nvPicPr = asObj(pic['p:nvPicPr']);
        const cNvPr = asObj(nvPicPr?.['p:cNvPr']);
        const alt =
          typeof cNvPr?.['@_descr'] === 'string' && cNvPr['@_descr']
            ? cNvPr['@_descr']
            : `Slide ${i + 1} image`;

        elements.push({
          type: 'image',
          ...rect,
          src: `data:${imgMime};base64,${imgBuf.toString('base64')}`,
          alt,
        });
      }

      // Tables (<p:graphicFrame><a:graphic><a:graphicData><a:tbl>)
      for (const rawGf of asArray(tree['p:graphicFrame'])) {
        const gf = asObj(rawGf);
        if (!gf) continue;
        const rect = extractRect(asObj(gf['p:xfrm']), slideW, slideH);
        const tbl = asObj(
          asObj(asObj(gf['a:graphic'])?.['a:graphicData'])?.['a:tbl'],
        );
        if (!rect || !tbl) continue;

        const rows: PptxTableCell[][] = [];
        for (const rawTr of asArray(tbl['a:tr'])) {
          const tr = asObj(rawTr);
          if (!tr) continue;
          const cells: PptxTableCell[] = [];
          for (const rawTc of asArray(tr['a:tc'])) {
            const tc = asObj(rawTc);
            if (!tc) continue;
            const paras = extractParagraphsFromTxBody(asObj(tc['a:txBody']), themeColors);
            const text = paras
              .map((p) => p.runs.map((r) => r.text).join(''))
              .join('\n')
              .trim();
            const tcPr = asObj(tc['a:tcPr']);
            cells.push({
              text,
              fillColor: extractColorFromNode(tcPr?.['a:solidFill'], themeColors),
              color: paras[0]?.runs[0]?.color ?? null,
              bold: paras[0]?.runs[0]?.bold ?? false,
              colSpan: tc['@_gridSpan'] ? Number(tc['@_gridSpan']) || undefined : undefined,
              rowSpan: tc['@_rowSpan'] ? Number(tc['@_rowSpan']) || undefined : undefined,
            });
          }
          if (cells.length > 0) rows.push(cells);
        }
        if (rows.length > 0) {
          elements.push({ type: 'table', ...rect, rows });
        }
      }

      // Nested group shapes (<p:grpSp>)
      for (const rawGrp of asArray(tree['p:grpSp'])) {
        await parseTree(asObj(rawGrp));
      }
    };

    await parseTree(spTree);

    // Speaker notes
    let notes: string | null = null;
    for (const rel of slideRels.values()) {
      if (rel.type.includes('notesSlide')) {
        const notesPath = resolveZipTarget(slideDir, rel.target);
        const notesFile = zip.file(notesPath);
        if (notesFile) {
          try {
            const notesXml = parseXml(await notesFile.async('string'));
            const notesSpTree = asObj(
              asObj(asObj(notesXml['p:notes'])?.['p:cSld'])?.['p:spTree'],
            );
            const noteLines: string[] = [];
            for (const rawSp of asArray(notesSpTree?.['p:sp'])) {
              const sp = asObj(rawSp);
              const nvSpPr = asObj(sp?.['p:nvSpPr']);
              const ph = asObj(asObj(nvSpPr?.['p:nvPr'])?.['p:ph']);
              if (ph?.['@_type'] === 'sldNum') continue;
              const paras = extractParagraphsFromTxBody(asObj(sp?.['p:txBody']), themeColors);
              for (const p of paras) {
                const line = p.runs.map((r) => r.text).join('').trim();
                if (line) noteLines.push(line);
              }
            }
            if (noteLines.length > 0) notes = noteLines.join('\n');
          } catch {
            // Skip unreadable notes
          }
        }
        break;
      }
    }

    slides.push({
      index: i,
      number: i + 1,
      backgroundCss,
      elements,
      notes,
    });
  }

  return {
    kind: 'pptx',
    slideWidthPt: Math.round(slideW / EMU_PER_POINT),
    slideHeightPt: Math.round(slideH / EMU_PER_POINT),
    aspectRatio: slideW / slideH,
    slideCount: orderedSlidePaths.length,
    truncated,
    slides,
    warnings: Array.from(new Set(warnings)),
  };
}

async function parseDocxPreview(buffer: Buffer): Promise<DocumentPreviewPayload> {
  if (buffer.length > MAX_PREVIEW_PARSE_BYTES) {
    throw new Error('FILE_TOO_LARGE_FOR_PREVIEW');
  }

  const result = await mammoth.convertToHtml(
    { buffer },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        const base64 = await image.read('base64');
        const mime = (image.contentType || '').toLowerCase();
        if (
          !['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(mime) ||
          base64.length > MAX_EMBEDDED_IMAGE_BYTES * 1.4
        ) {
          return { src: '' };
        }
        return { src: `data:${mime};base64,${base64}` };
      }),
    },
  );

  const safeHtml = sanitizeHtml(result.value || '', {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'br', 'hr',
      'strong', 'b', 'em', 'i', 'u', 's', 'sup', 'sub',
      'ul', 'ol', 'li',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'blockquote', 'pre', 'code',
      'a', 'img',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title'],
      th: ['colspan', 'rowspan'],
      td: ['colspan', 'rowspan'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: {
      img: ['data'],
    },
    transformTags: {
      a: sanitizeHtml.simpleTransform('a', {
        target: '_blank',
        rel: 'noopener noreferrer nofollow',
      }),
      img: (tagName, attribs) => {
        const src = attribs.src || '';
        const ok = /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(src);
        return ok
          ? { tagName, attribs }
          : { tagName: 'span', attribs: {} };
      },
    },
  });

  return {
    kind: 'docx',
    html: safeHtml,
    warnings: result.messages.map((m) => m.message).slice(0, 6),
  };
}

function cellValueToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val;
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text;
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text ?? '').join('');
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result);
    }
    if ('hyperlink' in val && typeof val.hyperlink === 'string') {
      return 'text' in val && typeof val.text === 'string' ? val.text : val.hyperlink;
    }
  }
  return '';
}

async function parseXlsxPreview(buffer: Buffer): Promise<DocumentPreviewPayload> {
  if (buffer.length > MAX_PREVIEW_PARSE_BYTES) {
    throw new Error('FILE_TOO_LARGE_FOR_PREVIEW');
  }

  const workbook = new ExcelJS.Workbook();
  const ab = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;
  await workbook.xlsx.load(ab);

  const warnings: string[] = [];
  const sheets: SpreadsheetSheetPreview[] = [];

  for (const ws of workbook.worksheets.slice(0, MAX_SPREADSHEET_SHEETS)) {
    const rows: string[][] = [];
    const totalRows = ws.rowCount;
    const totalCols = Math.min(Math.max(1, ws.columnCount || 1), MAX_SHEET_COLS);
    const takeRows = Math.min(totalRows, MAX_XLSX_ROWS);

    for (let r = 1; r <= takeRows; r++) {
      const row = ws.getRow(r);
      const vals: string[] = [];
      let nonEmpty = false;
      for (let c = 1; c <= totalCols; c++) {
        const txt = cellValueToString(row.getCell(c).value);
        if (txt) nonEmpty = true;
        vals.push(txt);
      }
      if (nonEmpty || rows.length > 0) {
        rows.push(vals);
      }
    }

    sheets.push({
      name: ws.name || `Sheet ${sheets.length + 1}`,
      rowCount: totalRows,
      colCount: ws.columnCount || totalCols,
      truncated: totalRows > MAX_XLSX_ROWS || ws.columnCount > MAX_SHEET_COLS,
      rows,
    });
  }

  if (workbook.worksheets.length > MAX_SPREADSHEET_SHEETS) {
    warnings.push(`Showing the first ${MAX_SPREADSHEET_SHEETS} of ${workbook.worksheets.length} sheets.`);
  }

  return {
    kind: 'spreadsheet',
    format: 'xlsx',
    sheets,
    warnings,
  };
}

function parseCsvRows(text: string): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  let truncated = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      if (row.length < MAX_SHEET_COLS) row.push(cell);
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      if (row.length < MAX_SHEET_COLS) row.push(cell);
      rows.push(row);
      if (rows.length >= MAX_CSV_ROWS) {
        truncated = i + 2 < text.length;
        break;
      }
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      if (row.length < MAX_SHEET_COLS) row.push(cell);
      rows.push(row);
      if (rows.length >= MAX_CSV_ROWS) {
        truncated = i + 1 < text.length;
        break;
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (!truncated && (cell.length > 0 || row.length > 0)) {
    if (row.length < MAX_SHEET_COLS) row.push(cell);
    rows.push(row);
  }

  return { rows, truncated };
}

function parseCsvPreview(buffer: Buffer): DocumentPreviewPayload {
  const slice = buffer.length > MAX_TEXT_BYTES * 2 ? buffer.subarray(0, MAX_TEXT_BYTES * 2) : buffer;
  const raw = slice.toString('utf8').replace(/^\uFEFF/, '');
  const { rows, truncated } = parseCsvRows(raw);
  const colCount = rows.reduce((m, r) => Math.max(m, r.length), 0);

  return {
    kind: 'spreadsheet',
    format: 'csv',
    sheets: [
      {
        name: 'CSV Data',
        rowCount: rows.length,
        colCount,
        truncated: truncated || buffer.length > MAX_TEXT_BYTES * 2,
        rows,
      },
    ],
    warnings:
      truncated || buffer.length > MAX_TEXT_BYTES * 2
        ? ['Large CSV truncated for smooth browser preview. Download when permitted to view all rows.']
        : [],
  };
}

function parseTextPreview(buffer: Buffer): DocumentPreviewPayload {
  const truncated = buffer.length > MAX_TEXT_BYTES;
  const slice = truncated ? buffer.subarray(0, MAX_TEXT_BYTES) : buffer;
  const text = slice.toString('utf8').replace(/^\uFEFF/, '');
  const lineCount = text.length === 0 ? 0 : text.split(/\r?\n/).length;

  return {
    kind: 'text',
    text,
    byteLength: buffer.length,
    lineCount,
    truncated,
  };
}

export async function buildDocumentPreviewPayload(options: {
  resourceId: string;
  buffer: Buffer;
  mimeType: string;
  filePath: string;
  allowDownload: boolean;
}): Promise<DocumentPreviewPayload> {
  const format = detectDocumentFormat(options.mimeType, options.filePath);

  if (format === 'pdf') {
    return {
      kind: 'pdf',
      previewUrl: `/api/resources/${options.resourceId}/file?mode=preview${options.allowDownload ? '' : '#toolbar=0&navpanes=0'}`,
    };
  }
  if (format === 'image') {
    return {
      kind: 'image',
      previewUrl: `/api/resources/${options.resourceId}/file?mode=preview`,
    };
  }
  if (format === 'pptx') return parsePptxPreview(options.buffer);
  if (format === 'docx') return parseDocxPreview(options.buffer);
  if (format === 'xlsx') return parseXlsxPreview(options.buffer);
  if (format === 'csv') return parseCsvPreview(options.buffer);
  if (format === 'txt') return parseTextPreview(options.buffer);

  if (format === 'ppt' || format === 'doc' || format === 'xls') {
    const labelMap = {
      ppt: 'Legacy PowerPoint (.ppt)',
      doc: 'Legacy Word Document (.doc)',
      xls: 'Legacy Excel Workbook (.xls)',
    };
    const modernMap = { ppt: '.pptx', doc: '.docx', xls: '.xlsx' };
    return {
      kind: 'unsupported_legacy',
      extension: format,
      label: labelMap[format],
      message: `Inline rendering for legacy binary .${format} files requires LibreOffice on the server (not available in this runtime). Documents are never uploaded to third-party conversion services. Re-save as ${modernMap[format]} for full slide/document preview${options.allowDownload ? ', or download the original file to view offline.' : '.'}`,
    };
  }

  return {
    kind: 'unsupported_legacy',
    extension: format,
    label: 'Unsupported Preview Format',
    message:
      'Inline preview is not available for this file format. Private files are never sent to external third-party previewers.',
  };
}
