export type PptxTextRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  fontSizePt?: number;
};

export type PptxParagraph = {
  align?: 'left' | 'center' | 'right' | 'justify';
  bullet?: string | null;
  level?: number;
  runs: PptxTextRun[];
};

export type PptxBaseRect = {
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
};

export type PptxTextElement = PptxBaseRect & {
  type: 'text';
  fillColor?: string | null;
  borderColor?: string | null;
  verticalAlign?: 'top' | 'middle' | 'bottom';
  paragraphs: PptxParagraph[];
};

export type PptxImageElement = PptxBaseRect & {
  type: 'image';
  src: string;
  alt: string;
};

export type PptxTableCell = {
  text: string;
  fillColor?: string | null;
  color?: string | null;
  bold?: boolean;
  colSpan?: number;
  rowSpan?: number;
};

export type PptxTableElement = PptxBaseRect & {
  type: 'table';
  rows: PptxTableCell[][];
};

export type PptxElement = PptxTextElement | PptxImageElement | PptxTableElement;

export interface PptxSlidePreview {
  index: number;
  number: number;
  backgroundCss: string;
  elements: PptxElement[];
  notes: string | null;
}

export interface SpreadsheetSheetPreview {
  name: string;
  rowCount: number;
  colCount: number;
  truncated: boolean;
  rows: string[][];
}

export type DocumentPreviewPayload =
  | {
      kind: 'pptx';
      slideWidthPt: number;
      slideHeightPt: number;
      aspectRatio: number;
      slideCount: number;
      truncated: boolean;
      slides: PptxSlidePreview[];
      warnings: string[];
    }
  | {
      kind: 'docx';
      html: string;
      warnings: string[];
    }
  | {
      kind: 'spreadsheet';
      format: 'xlsx' | 'csv';
      sheets: SpreadsheetSheetPreview[];
      warnings: string[];
    }
  | {
      kind: 'text';
      text: string;
      byteLength: number;
      lineCount: number;
      truncated: boolean;
    }
  | {
      kind: 'pdf';
      previewUrl: string;
      fallbackUrl?: string;
      signed?: boolean;
      expiresInSeconds?: number;
    }
  | {
      kind: 'image';
      previewUrl: string;
      fallbackUrl?: string;
      signed?: boolean;
      expiresInSeconds?: number;
    }
  | {
      kind: 'unsupported_legacy';
      extension: string;
      label: string;
      message: string;
    };
