import JSZip from 'jszip';
import { describe, expect, it, vi } from 'vitest';
import {
  extractDocumentPages,
  extractPdfPages,
  isSupportedDocumentExtension,
} from '../../rag/extractor.js';

describe('extractor', () => {
  it('accepts supported formats and rejects others', () => {
    expect(isSupportedDocumentExtension('book.pdf')).toBe(true);
    expect(isSupportedDocumentExtension('notes.md')).toBe(true);
    expect(isSupportedDocumentExtension('notes.markdown')).toBe(true);
    expect(isSupportedDocumentExtension('readme.txt')).toBe(true);
    expect(isSupportedDocumentExtension('report.docx')).toBe(true);
    expect(isSupportedDocumentExtension('slides.pptx')).toBe(true);
    expect(isSupportedDocumentExtension('legacy.ppt')).toBe(false);
    expect(isSupportedDocumentExtension('image.png')).toBe(false);
  });

  it('parses Markdown preserving heading font sizes', async () => {
    const md = Buffer.from(
      '# Unit 1: Basics\nIntro paragraph.\n## 1.1 Subtopic\nMore details.',
      'utf-8',
    );
    const pages = await extractDocumentPages(md, 'basics.md');

    expect(pages).toHaveLength(1);
    expect(pages[0].pageNumber).toBe(1);
    expect(pages[0].lines[0].text).toBe('Unit 1: Basics');
    expect(pages[0].lines[0].fontSize).toBeGreaterThan(pages[0].lines[1].fontSize);
    expect(pages[0].lines[2].fontSize).toBeGreaterThan(pages[0].lines[3].fontSize);
  });

  it('parses plain TXT cleanly', async () => {
    const txt = Buffer.from('Alpha line\n\nBeta line\nGamma line', 'utf-8');
    const pages = await extractDocumentPages(txt, 'sample.txt');

    expect(pages).toHaveLength(1);
    expect(pages[0].lines).toHaveLength(3);
    expect(pages[0].text).toMatch(/Alpha line/);
    expect(pages[0].text).toMatch(/Gamma line/);
  });

  it('parses PPTX slide-by-slide with XML entity decoding', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/slides/slide1.xml',
      '<p:sld><a:p><a:r><a:t>DBMS &amp; SQL</a:t></a:r></a:p><a:p><a:r><a:t>Tables &lt;rows&gt;</a:t></a:r></a:p></p:sld>',
    );
    zip.file(
      'ppt/slides/slide2.xml',
      '<p:sld><a:p><a:r><a:t>Normalization</a:t></a:r></a:p></p:sld>',
    );
    const buf = await zip.generateAsync({ type: 'nodebuffer' });

    const pages = await extractDocumentPages(buf, 'lecture.pptx');

    expect(pages).toHaveLength(2);
    expect(pages[0].pageNumber).toBe(1);
    expect(pages[0].lines[0].text).toBe('DBMS & SQL');
    expect(pages[0].lines[1].text).toBe('Tables <rows>');
    expect(pages[1].pageNumber).toBe(2);
    expect(pages[1].lines[0].text).toBe('Normalization');
  });

  it('ignores self-closing <a:p/>, <a:t/>, and <a:tab/> tags in PPTX slides', async () => {
    const zip = new JSZip();
    zip.file(
      'ppt/slides/slide1.xml',
      '<p:sld><a:p/><a:p><a:r><a:t/><a:tab/><a:t>Clean Title</a:t></a:r></a:p><a:p><a:r><a:t xml:space="preserve">Body text</a:t></a:r></a:p></p:sld>',
    );
    const buf = await zip.generateAsync({ type: 'nodebuffer' });

    const pages = await extractDocumentPages(buf, 'self-closing.pptx');

    expect(pages).toHaveLength(1);
    expect(pages[0].lines.map((l) => l.text)).toEqual([
      'Clean Title',
      'Body text',
    ]);
  });

  it('rejects legacy binary .ppt with helpful message', async () => {
    await expect(
      extractDocumentPages(Buffer.from('binary'), 'old.ppt'),
    ).rejects.toThrow(/\.pptx|\.pdf/i);
  });

  const mockPdf = (embeddedText: string[]) => {
    vi.doMock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: embeddedText.length,
          getPage: async (pageNumber: number) => ({
            getTextContent: async () => ({
              items: [{ str: embeddedText[pageNumber - 1], transform: [12, 0, 0, 12, 0, 0] }],
            }),
            cleanup: vi.fn(),
          }),
          cleanup: vi.fn().mockResolvedValue(undefined),
        }),
        destroy: vi.fn().mockResolvedValue(undefined),
      }),
    }));
  };

  it('recognizes only pages without embedded text and preserves their page numbers', async () => {
    mockPdf(['Embedded heading', ' ', 'Embedded footer']);
    const ocr = vi.fn().mockResolvedValue('Scanned heading\nScanned body');
    const pdf = Buffer.from('%PDF-1.4');

    try {
      const pages = await extractPdfPages(pdf, ocr);
      expect(ocr).toHaveBeenCalledExactlyOnceWith(pdf, 2);
      expect(pages.map(({ pageNumber, text }) => [pageNumber, text])).toEqual([
        [1, 'Embedded heading'],
        [2, 'Scanned heading\nScanned body'],
        [3, 'Embedded footer'],
      ]);
      expect(pages[1].lines.map(({ pageNumber }) => pageNumber)).toEqual([2, 2]);
    } finally {
      vi.doUnmock('pdfjs-dist/legacy/build/pdf.mjs');
    }
  });

  it('explains how to enable OCR for a fully scanned PDF', async () => {
    mockPdf(['']);
    try {
      await expect(extractPdfPages(Buffer.from('%PDF-1.4'), null)).rejects.toThrow('ENABLE_OCR=true');
    } finally {
      vi.doUnmock('pdfjs-dist/legacy/build/pdf.mjs');
    }
  });

  it('reports the page number when OCR fails', async () => {
    mockPdf(['Embedded heading', '']);
    const ocr = vi.fn().mockRejectedValue(new Error('tesseract is missing'));
    try {
      await expect(extractPdfPages(Buffer.from('%PDF-1.4'), ocr)).rejects.toThrow(
        'PDF OCR failed on page 2: tesseract is missing',
      );
    } finally {
      vi.doUnmock('pdfjs-dist/legacy/build/pdf.mjs');
    }
  });

  it('cleans up pdfDocument and destroys loadingTask even when PDF extraction fails', async () => {
    const docCleanup = vi.fn().mockResolvedValue(undefined);
    const taskDestroy = vi.fn().mockResolvedValue(undefined);
    const pageCleanup = vi.fn();

    vi.doMock('pdfjs-dist/legacy/build/pdf.mjs', () => ({
      getDocument: () => ({
        promise: Promise.resolve({
          numPages: 1,
          getPage: async () => ({
            getTextContent: async () => {
              throw new Error('corrupt page stream');
            },
            cleanup: pageCleanup,
          }),
          cleanup: docCleanup,
        }),
        destroy: taskDestroy,
      }),
    }));

    try {
      await expect(extractPdfPages(Buffer.from('%PDF-1.4'))).rejects.toThrow(
        'corrupt page stream',
      );
      expect(pageCleanup).toHaveBeenCalledTimes(1);
      expect(docCleanup).toHaveBeenCalledTimes(1);
      expect(taskDestroy).toHaveBeenCalledTimes(1);
    } finally {
      vi.doUnmock('pdfjs-dist/legacy/build/pdf.mjs');
    }
  });
});
