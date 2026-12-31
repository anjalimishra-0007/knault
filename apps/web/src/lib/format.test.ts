import { describe, expect, it } from 'vitest';
import {
  formatFileSize,
  formatShortDate,
  createId,
  getFileBadge,
} from './format';

describe('formatFileSize', () => {
  it('formats zero bytes', () => {
    expect(formatFileSize(0)).toBe('0 B');
  });

  it('formats sizes below one kilobyte in bytes', () => {
    expect(formatFileSize(1)).toBe('1 B');
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(1023)).toBe('1023 B');
  });

  it('formats kilobytes with one decimal place', () => {
    expect(formatFileSize(1024)).toBe('1.0 KB');
    expect(formatFileSize(1536)).toBe('1.5 KB');
    expect(formatFileSize(2048)).toBe('2.0 KB');
  });

  it('rounds kilobytes to one decimal place', () => {
    expect(formatFileSize(1100)).toBe('1.1 KB');
  });

  it('formats megabytes with two decimal places', () => {
    expect(formatFileSize(1024 * 1024)).toBe('1.00 MB');
    expect(formatFileSize(1024 * 1024 * 1.5)).toBe('1.50 MB');
    expect(formatFileSize(1024 * 1024 * 2)).toBe('2.00 MB');
  });

  it('rounds megabytes to two decimal places', () => {
    expect(formatFileSize(1234567)).toBe('1.18 MB');
  });
});

describe('formatShortDate', () => {
  it('formats a valid ISO date using the local date format', () => {
    const iso = '2026-06-15T12:00:00.000Z';

    const expected = new Date(iso).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    expect(formatShortDate(iso)).toBe(expected);
  });

  it('returns the invalid date fallback for invalid input', () => {
    expect(formatShortDate('invalid-date')).toBe(
      new Date(NaN).toLocaleDateString(),
    );
  });

  it('returns the invalid date fallback for an empty string', () => {
    expect(formatShortDate('')).toBe(
      new Date(NaN).toLocaleDateString(),
    );
  });
});

describe('createId', () => {
  it('creates an ID containing the provided prefix', () => {
    expect(createId('note')).toMatch(/^note-\d+-[a-z0-9]{0,5}$/);
  });

  it('preserves prefixes containing hyphens', () => {
    expect(createId('custom-note')).toMatch(
      /^custom-note-\d+-[a-z0-9]{0,5}$/,
    );
  });

  it('generates unique IDs across consecutive calls', () => {
    const ids = Array.from({ length: 10 }, () => createId('note'));

    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('getFileBadge', () => {
  it.each([
    ['document.pdf', 'PDF'],
    ['notes.md', 'MD'],
    ['notes.markdown', 'MD'],
    ['readme.txt', 'TXT'],
    ['report.docx', 'DOCX'],
    ['slides.pptx', 'PPTX'],
  ])('returns the correct badge for %s', (filename, label) => {
    const badge = getFileBadge(filename);

    expect(badge.label).toBe(label);
    expect(badge.className).not.toBe('');
  });

  it.each([
    ['DOCUMENT.PDF', 'PDF'],
    ['NOTES.MD', 'MD'],
    ['README.TXT', 'TXT'],
    ['REPORT.DOCX', 'DOCX'],
    ['SLIDES.PPTX', 'PPTX'],
    ['NOTES.MARKDOWN', 'MD'],
  ])('handles uppercase extensions for %s', (filename, label) => {
    expect(getFileBadge(filename).label).toBe(label);
  });

  it.each([
    'image.png',
    'archive.zip',
    'unknown.xyz',
    'README',
    '',
  ])('returns the PDF fallback badge for "%s"', (filename) => {
    expect(getFileBadge(filename)).toEqual(
      getFileBadge('document.pdf'),
    );
  });
});