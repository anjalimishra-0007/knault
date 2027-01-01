import type { KnowledgeNode, SubjectFolder } from '@knowledge-vault/shared';
import { describe, expect, it } from 'vitest';
import { buildNodeContentResponse } from '../../modules/graph/contentService.js';
import { PageStore } from '../../modules/graph/pageStore.js';

const folder: SubjectFolder = {
  id: 'folder', name: 'Reading', createdAt: '2026-01-01',
  documents: ['a', 'b'].map((id) => ({
    id, folderId: 'folder', name: id + '.pdf', size: 1, status: 'ready', uploadedAt: '2026-01-01',
  })),
};
const topic: KnowledgeNode = {
  id: 'first', parentNodeId: 'root', documentId: 'a', label: 'Introduction',
  type: 'topic', level: 1, summary: '', keywords: [], references: [],
  pageRange: { start: 1, end: 1 },
};
const next = { ...topic, id: 'second', label: 'Methods' };
const root: KnowledgeNode = {
  ...topic, level: 0, type: 'subject', parentNodeId: null, documentId: undefined, pageRange: undefined,
};

function read(node: KnowledgeNode, texts: Record<string, string[]>, siblings: KnowledgeNode[] = []) {
  class MemoryPages extends PageStore {
    override getPages(id: string) {
      return (texts[id] ?? []).map((text, i) => ({ pageNumber: i + 1, text, lines: [] }));
    }
  }
  return buildNodeContentResponse(node, [node, ...siblings], folder, new MemoryPages());
}

describe('buildNodeContentResponse', () => {
  const body = 'Introduction\n' + 'Section text. '.repeat(15).trim();
  const page = 'Previous section\n' + body + '\nMethods\nKeep this in the full page.';

  it('slices the displayed section between headings without losing page text', () => {
    const result = read(topic, { a: [page] }, [next]);
    expect(result.sectionContent).toContain(body);
    expect(result.sectionContent).not.toContain('Previous section');
    expect(result.sectionContent).not.toContain('Methods');
    expect(result.pages[0].text).toBe(page);
  });

  it('ignores a matching heading from a sibling in another document', () => {
    const result = read(topic, { a: [page, 'Appendix'], b: ['Other'] },
      [{ ...next, documentId: 'b', pageRange: { start: 2, end: 2 } }]);
    expect(result.sectionContent).toContain('Appendix');
    expect(result.pageRange).toEqual({ start: 1, end: 2 });
    expect(read(topic, { a: [page] }, [{ ...next, documentId: 'b' }]).sectionContent)
      .toContain('Keep this in the full page.');
  });

  it('keeps the requested range across documents instead of mixing page numbers', () => {
    const texts = { a: ['First', 'Second'], b: ['Other'] };
    expect(read(root, texts).pageRange).toBeNull();
    const pageRange = { start: 1, end: 4 };
    const result = read({ ...root, pageRange }, texts);
    expect(result.pageRange).toEqual(pageRange);
    expect(result.pages.map((p) => p.documentId)).toEqual(['a', 'a', 'b']);
  });

  it('adds the notice only beyond 25 pages and retains the full range', () => {
    const pages = Array.from({ length: 25 }, (_, i) => 'Page body ' + i);
    const exact = read(root, { a: pages });
    expect(exact.truncatedForView).toBe(false);
    expect(exact.sectionContent).not.toContain('Showing first');
    const result = read(root, { a: [...pages, 'Last page'] });
    expect(result.truncatedForView).toBe(true);
    expect(result.pages).toHaveLength(25);
    expect(result.totalMatchedPages).toBe(26);
    expect(result.pageRange).toEqual({ start: 1, end: 26 });
    expect(result.sectionContent).toContain('Showing first 25 of 26 pages');
    expect(result.sectionContent).not.toContain('Last page');
  });
});
