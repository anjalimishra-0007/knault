import JSZip from 'jszip';
import mammoth from 'mammoth';
import { env } from '../config/env.js';
import { recognizePdfPage } from './pdfOcr.js';
import type { ExtractedLine, ExtractedPage } from './types.js';

interface PdfTextItem {
  str: string;
  transform: number[];
  height?: number;
}

const SUPPORTED_EXTENSIONS = new Set([
  '.pdf',
  '.md',
  '.markdown',
  '.txt',
  '.docx',
  '.pptx',
]);

const LOGICAL_PAGE_CHARS = 3000;

function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  return idx >= 0 ? filename.slice(idx).toLowerCase() : '';
}

export function isSupportedDocumentExtension(filename: string): boolean {
  return SUPPORTED_EXTENSIONS.has(getExtension(filename));
}

function decodeXmlEntities(raw: string): string {
  // Decode in a single pass so &amp;lt; is not double-decoded to <, and use fromCodePoint for non-BMP chars.
  return raw.replace(
    /&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g,
    (match, entity: string) => {
      switch (entity) {
        case 'amp':
          return '&';
        case 'lt':
          return '<';
        case 'gt':
          return '>';
        case 'quot':
          return '"';
        case 'apos':
          return "'";
        default: {
          const codePoint = entity.startsWith('#x')
            ? parseInt(entity.slice(2), 16)
            : parseInt(entity.slice(1), 10);
          return Number.isInteger(codePoint) &&
            codePoint >= 0 &&
            codePoint <= 0x10ffff
            ? String.fromCodePoint(codePoint)
            : match;
        }
      }
    },
  );
}

function splitLinesIntoPages(
  lines: Array<{ text: string; fontSize: number }>,
): ExtractedPage[] {
  const pages: ExtractedPage[] = [];
  let currentLines: ExtractedLine[] = [];
  let currentChars = 0;
  let pageNumber = 1;

  const flush = () => {
    if (currentLines.length === 0) return;
    pages.push({
      pageNumber,
      text: currentLines.map((l) => l.text).join('\n'),
      lines: currentLines,
    });
    pageNumber += 1;
    currentLines = [];
    currentChars = 0;
  };

  for (const item of lines) {
    const clean = item.text
      .replace(/[\uE000-\uF8FF]+/g, '• ')
      .replace(/\u00a0/g, ' ')
      .trim();
    if (!clean) continue;

    // Prefer starting a new logical page at major headings once the page is reasonably full
    if (
      currentChars >= LOGICAL_PAGE_CHARS * 0.7 &&
      item.fontSize >= 18
    ) {
      flush();
    } else if (currentChars >= LOGICAL_PAGE_CHARS) {
      flush();
    }

    currentLines.push({
      text: clean,
      fontSize: item.fontSize,
      pageNumber,
    });
    currentChars += clean.length + 1;
  }

  flush();
  return pages;
}

/**
 * Extracts text page-by-page from a PDF buffer using PDF.js.
 * Preserves visual line breaks and approximate font sizes so the
 * heading-based hierarchy builder can detect Units, Topics, and Subtopics.
 * When enabled, OCR runs only on pages with no usable embedded text.
 */
export async function extractPdfPages(
  fileBuffer: Buffer,
  ocr: typeof recognizePdfPage | null = env.enableOcr ? recognizePdfPage : null,
): Promise<ExtractedPage[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(fileBuffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  let pdfDocument: Awaited<typeof loadingTask.promise> | undefined;
  try {
    pdfDocument = await loadingTask.promise;
    const pages: ExtractedPage[] = [];

    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
      const page = await pdfDocument.getPage(pageNumber);
      try {
        const content = await page.getTextContent();

        const lineBuckets = new Map<number, { items: PdfTextItem[]; maxFontSize: number }>();

        for (const rawItem of content.items) {
          if (!('str' in rawItem) || typeof rawItem.str !== 'string') continue;
          const text = rawItem.str.trim();
          if (!text) continue;

          const item = rawItem as PdfTextItem;
          const y = Math.round((item.transform?.[5] ?? 0) / 3) * 3;
          const fontSize = Math.abs(item.height || item.transform?.[0] || 10);

          const bucket = lineBuckets.get(y) ?? { items: [], maxFontSize: 0 };
          bucket.items.push(item);
          if (fontSize > bucket.maxFontSize) {
            bucket.maxFontSize = fontSize;
          }
          lineBuckets.set(y, bucket);
        }

        const sortedYs = Array.from(lineBuckets.keys()).sort((a, b) => b - a);
        const lines: ExtractedLine[] = [];

        for (const y of sortedYs) {
          const bucket = lineBuckets.get(y)!;
          bucket.items.sort((a, b) => (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0));
          const lineText = bucket.items
            .map((item) => item.str)
            .join(' ')
            .replace(/[\uE000-\uF8FF]+/g, '• ')
            .replace(/\u00a0/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

          if (lineText) {
            lines.push({
              text: lineText,
              fontSize: bucket.maxFontSize,
              pageNumber,
            });
          }
        }

        if (ocr && lines.length === 0) {
          console.info(`[PDF OCR] Recognizing page ${pageNumber} of ${pdfDocument.numPages}`);
          let recognized: string;
          try {
            recognized = await ocr(fileBuffer, pageNumber);
          } catch (error) {
            const message = error instanceof Error ? error.message : 'The OCR engine returned an error.';
            throw new Error(`PDF OCR failed on page ${pageNumber}: ${message}`, { cause: error });
          }
          for (const line of recognized.split(/\r?\n/)) {
            const text = line.trim();
            if (text) lines.push({ text, fontSize: 10, pageNumber });
          }
        }

        pages.push({
          pageNumber,
          text: lines.map((line) => line.text).join('\n'),
          lines,
        });
      } finally {
        page.cleanup();
      }
    }

    if (!pages.some((page) => page.lines.length > 0)) {
      throw new Error(ocr
        ? 'PDF OCR did not recognize any text.'
        : 'This PDF has no extractable text. Set ENABLE_OCR=true and install Poppler and Tesseract to process scanned pages.');
    }
    return pages;
  } finally {
    await pdfDocument?.cleanup().catch(() => {});
    await loadingTask.destroy().catch(() => {});
  }
}

/**
 * Extracts Markdown (.md / .markdown) preserving heading hierarchy via fontSize.
 */
function extractMarkdownPages(fileBuffer: Buffer): ExtractedPage[] {
  const raw = fileBuffer.toString('utf-8').replace(/\r\n/g, '\n');
  const lines: Array<{ text: string; fontSize: number }> = [];

  for (const rawLine of raw.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const fontSize = Math.max(11, 24 - level * 2); // # -> 22, ## -> 20, ### -> 18...
      lines.push({ text: heading[2].trim(), fontSize });
    } else {
      lines.push({ text: trimmed, fontSize: 10 });
    }
  }

  return splitLinesIntoPages(lines);
}

/**
 * Extracts plain text (.txt) into logical pages.
 */
function extractTextPages(fileBuffer: Buffer): ExtractedPage[] {
  const raw = fileBuffer.toString('utf-8').replace(/\r\n/g, '\n');
  const lines = raw
    .split('\n')
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ text, fontSize: 10 }));

  return splitLinesIntoPages(lines);
}

/**
 * Extracts Word (.docx) documents using mammoth.
 */
async function extractDocxPages(fileBuffer: Buffer): Promise<ExtractedPage[]> {
  const result = await mammoth.extractRawText({ buffer: fileBuffer });
  const lines = result.value
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((text) => text.trim())
    .filter(Boolean)
    .map((text) => ({ text, fontSize: 10 }));

  return splitLinesIntoPages(lines);
}

/**
 * Extracts PowerPoint (.pptx) slide-by-slide so Slide N = Page N.
 */
async function extractPptxPages(fileBuffer: Buffer): Promise<ExtractedPage[]> {
  const zip = await JSZip.loadAsync(fileBuffer);
  const slideEntries = Object.keys(zip.files)
    .map((name) => {
      const match = name.match(/^ppt\/slides\/slide(\d+)\.xml$/);
      return match ? { name, slideNumber: Number(match[1]) } : null;
    })
    .filter((item): item is { name: string; slideNumber: number } => Boolean(item))
    .sort((a, b) => a.slideNumber - b.slideNumber);

  const pages: ExtractedPage[] = [];

  for (const entry of slideEntries) {
    const xml = await zip.files[entry.name].async('string');
    // Reject self-closing <a:p/> and <a:t/> (and non-<a:t> prefixes like <a:tab>) so raw XML is never swallowed.
    const paragraphMatches =
      xml.match(/<a:p(?:\s[^>]*)?(?<!\/)>[\s\S]*?<\/a:p>/g) ?? [];
    const lines: ExtractedLine[] = [];

    for (let idx = 0; idx < paragraphMatches.length; idx++) {
      const para = paragraphMatches[idx];
      const textRuns = Array.from(
        para.matchAll(/<a:t(?:\s[^>]*)?(?<!\/)>([\s\S]*?)<\/a:t>/g),
      )
        .map((m) => decodeXmlEntities(m[1]))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();

      if (textRuns) {
        lines.push({
          text: textRuns,
          // First non-empty line on a slide is typically the slide title
          fontSize: lines.length === 0 ? 18 : 11,
          pageNumber: entry.slideNumber,
        });
      }
    }

    if (lines.length > 0) {
      pages.push({
        pageNumber: entry.slideNumber,
        text: lines.map((l) => l.text).join('\n'),
        lines,
      });
    }
  }

  return pages;
}

/**
 * Unified multi-format extractor supporting PDF, Markdown, TXT, DOCX, and PPTX.
 */
export async function extractDocumentPages(
  fileBuffer: Buffer,
  filename: string,
): Promise<ExtractedPage[]> {
  const ext = getExtension(filename);

  switch (ext) {
    case '.pdf':
      return extractPdfPages(fileBuffer);
    case '.md':
    case '.markdown':
      return extractMarkdownPages(fileBuffer);
    case '.txt':
      return extractTextPages(fileBuffer);
    case '.docx':
      return extractDocxPages(fileBuffer);
    case '.pptx':
      return extractPptxPages(fileBuffer);
    case '.ppt':
      throw new Error(
        'Legacy binary .ppt format is not supported directly. Please save/export it as .pptx or .pdf.',
      );
    default:
      throw new Error(
        `Unsupported file type "${ext || 'unknown'}". Supported: .pdf, .md, .txt, .docx, .pptx`,
      );
  }
}
