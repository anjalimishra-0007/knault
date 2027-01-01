import { describe, expect, it } from 'vitest';
import {
  STICKY_COLOR_ORDER,
  STICKY_NOTE_STYLES,
  formatStickyNoteTime,
} from './stickyNoteStyles';

describe('STICKY_NOTE_STYLES and STICKY_COLOR_ORDER', () => {
  it('contains unique colors and every color exists in STICKY_NOTE_STYLES', () => {
    expect(new Set(STICKY_COLOR_ORDER).size).toBe(STICKY_COLOR_ORDER.length);
    for (const color of STICKY_COLOR_ORDER) {
      expect(STICKY_NOTE_STYLES[color]).toBeDefined();
    }
  });

  it('has non-empty card, swatch, and label strings for every entry', () => {
    for (const style of Object.values(STICKY_NOTE_STYLES)) {
      expect(style.card.trim()).not.toBe('');
      expect(style.swatch.trim()).not.toBe('');
      expect(style.label.trim()).not.toBe('');
    }
  });

  it('matches Object.keys(STICKY_NOTE_STYLES) with STICKY_COLOR_ORDER', () => {
    expect(Object.keys(STICKY_NOTE_STYLES).sort()).toEqual(
      [...STICKY_COLOR_ORDER].sort(),
    );
  });
});

describe('formatStickyNoteTime', () => {
  it('formats a valid ISO timestamp into a non-empty date string', () => {
    const iso = '2026-06-15T12:00:00.000Z';
    const expected = new Date(iso).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
    });

    const result = formatStickyNoteTime(iso);
    expect(result).toBe(expected);
    expect(result.trim()).not.toBe('');
  });

  it('handles an invalid date string without throwing', () => {
    expect(formatStickyNoteTime('invalid-date')).toBe(
      new Date(NaN).toLocaleDateString(),
    );
  });

  it('handles an empty string without throwing', () => {
    expect(formatStickyNoteTime('')).toBe(new Date(NaN).toLocaleDateString());
  });
});
