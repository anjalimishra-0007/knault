import { describe, expect, it } from 'vitest';
import {
  isCodeLine,
  isLikelyHeading,
  joinWrappedText,
  normalizeGlyphs,
} from './pdfBlockHelpers';

describe('normalizeGlyphs', () => {
  it('replaces private-use bullet glyphs with a bullet', () => {
    expect(normalizeGlyphs('\uF0B7 First item')).toBe('• First item');
    expect(normalizeGlyphs('\uF0A7Second item')).toBe('• Second item');
  });

  it('covers the whole private-use range and merges repeated glyphs', () => {
    expect(normalizeGlyphs('\uE000Lowest')).toBe('• Lowest');
    expect(normalizeGlyphs('\uF8FFHighest')).toBe('• Highest');
    expect(normalizeGlyphs('\uF0B7\uF0B7\uF0B7 Repeated')).toBe('• Repeated');
  });

  it('replaces non-breaking spaces, collapses spaces and tabs, and trims the ends', () => {
    expect(normalizeGlyphs('Round\u00a0Robin')).toBe('Round Robin');
    expect(normalizeGlyphs('Round \t\u00a0  Robin')).toBe('Round Robin');
    expect(normalizeGlyphs('\u00a0\t Round Robin \t')).toBe('Round Robin');
  });

  it('returns an empty string for a blank line and leaves clean text unchanged', () => {
    expect(normalizeGlyphs(' \t\u00a0')).toBe('');
    expect(normalizeGlyphs('• Already clean')).toBe('• Already clean');
  });
});

describe('joinWrappedText', () => {
  it('rejoins a hyphenated word and keeps the hyphen', () => {
    expect(joinWrappedText('job-', 'type')).toBe('job-type');
    expect(joinWrappedText('Sorted by job-', 'type and priority')).toBe(
      'Sorted by job-type and priority',
    );
  });

  it('joins regular wrapped lines with a single space', () => {
    expect(joinWrappedText('The scheduler picks', 'the next process')).toBe(
      'The scheduler picks the next process',
    );
  });

  it('adds a space when the hyphen does not split a word', () => {
    expect(joinWrappedText('Ready queue -', 'holds processes')).toBe(
      'Ready queue - holds processes',
    );
    expect(joinWrappedText('pages 10-', 'twelve')).toBe('pages 10- twelve');
    expect(joinWrappedText('Non-', 'Preemptive')).toBe('Non- Preemptive');
  });
});

describe('isLikelyHeading', () => {
  it.each(['1. Introduction', '1.2. Process Scheduling', '2.10.3. Why the kernel uses queues'])(
    'accepts the numbered heading %j',
    (line) => {
      expect(isLikelyHeading(line)).toBe(true);
    },
  );

  it.each(['Process Scheduling', 'Round Robin Scheduling', 'Deadlock Prevention and Avoidance'])(
    'accepts the short Title Case line %j',
    (line) => {
      expect(isLikelyHeading(line)).toBe(true);
    },
  );

  it.each(['.', ';', ',', '!', '?'])('rejects a Title Case line ending with %j', (mark) => {
    expect(isLikelyHeading(`Process Scheduling${mark}`)).toBe(false);
  });

  it.each([
    '• Process Scheduling',
    '- Process Scheduling',
    '1) Process Scheduling',
    'a) Process Scheduling',
  ])('rejects the list item %j', (line) => {
    expect(isLikelyHeading(line)).toBe(false);
  });

  it.each(['SELECT Name FROM Students', 'CREATE TABLE Students'])(
    'rejects the SQL statement %j',
    (line) => {
      expect(isLikelyHeading(line)).toBe(false);
    },
  );

  it('rejects very short lines and lines over 72 characters', () => {
    const heading72 = `Process ${'A'.repeat(64)}`;

    expect(isLikelyHeading('')).toBe(false);
    expect(isLikelyHeading('OS')).toBe(false);
    expect(isLikelyHeading('I O')).toBe(true);
    expect(heading72).toHaveLength(72);
    expect(isLikelyHeading(heading72)).toBe(true);
    expect(isLikelyHeading(`${heading72}A`)).toBe(false);
  });

  it('rejects single words and lines with more than nine words', () => {
    expect(isLikelyHeading('Scheduling')).toBe(false);
    expect(isLikelyHeading('One Two Three Four Five Six Seven Eight Nine')).toBe(true);
    expect(isLikelyHeading('One Two Three Four Five Six Seven Eight Nine Ten')).toBe(false);
  });

  it('requires at least 60% of the words to be capitalized', () => {
    expect(isLikelyHeading('Shortest Job First with aging')).toBe(true);
    expect(isLikelyHeading('Priority Queue With Aging for ready jobs')).toBe(false);
    expect(isLikelyHeading('the scheduler picks the next process')).toBe(false);
  });
});

describe('isCodeLine', () => {
  it.each([
    'SELECT * FROM students',
    'CREATE TABLE students (',
    'WHERE marks > 80',
    'INNER JOIN courses ON courses.id = students.course_id',
    'GROUP  BY city',
    'COMMIT',
  ])('accepts the SQL line %j', (line) => {
    expect(isCodeLine(line)).toBe(true);
  });

  it.each(['int count = 0;', 'while (ready) {', '}'])(
    'accepts the short code line %j',
    (line) => {
      expect(isCodeLine(line)).toBe(true);
    },
  );

  it('limits lines with a code ending to fewer than 95 characters', () => {
    expect(isCodeLine(`${'a'.repeat(93)};`)).toBe(true);
    expect(isCodeLine(`${'a'.repeat(94)};`)).toBe(false);
  });

  it.each([
    'The scheduler picks the next process.',
    'Select the process with the shortest burst time.',
    'SELECTED processes move to the ready queue.',
    'Use the WHERE clause to filter rows.',
    '',
  ])('rejects the prose line %j', (line) => {
    expect(isCodeLine(line)).toBe(false);
  });
});
