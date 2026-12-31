import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeNode } from '@knowledge-vault/shared';
import { slugifyFilename } from '../../modules/notes/noteGenerator.js';
import { chunkPages } from '../../rag/chunker.js';
import { finalizeTree } from '../../rag/treeUtils.js';

describe('chunkPages', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('skips blank pages and preserves heading and page metadata', () => {
    const chunks = chunkPages(
      [
        { pageNumber: 1, text: '   \n\n  ', lines: [] },
        {
          pageNumber: 2,
          text: 'Unit 1 Introduction\nOperating systems manage CPU, memory, and I/O devices.',
          lines: [
            { text: 'Unit 1 Introduction', fontSize: 16, pageNumber: 2 },
            {
              text: 'Operating systems manage CPU, memory, and I/O devices.',
              fontSize: 12,
              pageNumber: 2,
            },
          ],
        },
      ],
      { folderId: 'folder-1', documentId: 'doc-1', documentName: 'os.pdf' },
    );

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      id: 'doc-1_chunk_0',
      folderId: 'folder-1',
      documentId: 'doc-1',
      documentName: 'os.pdf',
      pageNumber: 2,
      chunkIndex: 0,
      heading: 'Unit 1 Introduction',
    });
  });

  it('splits long text into overlapping chunks with monotonic chunkIndex', () => {
    const sentence = 'Processes communicate using pipes or shared memory regions. ';
    const longText = sentence.repeat(20);
    const chunks = chunkPages(
      [{ pageNumber: 3, text: longText, lines: [] }],
      { folderId: 'f', documentId: 'd', documentName: 'ipc.pdf' },
      { chunkSize: 300, chunkOverlap: 60 },
    );

    expect(chunks.length).toBeGreaterThan(2);
    expect(chunks.map((c) => c.chunkIndex)).toEqual(chunks.map((_, i) => i));
    expect(chunks.every((c) => c.pageNumber === 3)).toBe(true);
  });
});

function makeNode(id: string, parentNodeId: string | null, page?: number): KnowledgeNode {
  return {
    id,
    parentNodeId,
    label: id,
    type: 'concept',
    level: 0,
    summary: '',
    keywords: [],
    references: page ? [{ pageNumber: page, snippet: id }] : [],
  };
}

type TreeResult = ReturnType<typeof finalizeTree>;

/** Edges as sorted `parent>child` pairs, checked against each node's own parent link. */
function edgePairs({ nodes, edges }: TreeResult): string[] {
  const pairs = edges.map((e) => `${e.source}>${e.target}`).sort();
  const links = nodes.filter((n) => n.parentNodeId).map((n) => `${n.parentNodeId}>${n.id}`);
  expect(pairs).toEqual(links.sort());
  return pairs;
}

function countChildren({ edges }: TreeResult): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { source } of edges) counts.set(source, (counts.get(source) ?? 0) + 1);
  return counts;
}

describe('finalizeTree', () => {
  it('computes bottom-up pageRange, assigns types by depth, and sorts siblings by page', () => {
    const nodes: KnowledgeNode[] = [
      {
        id: 'root',
        parentNodeId: null,
        label: 'DBMS',
        type: 'concept',
        level: 9,
        summary: '',
        keywords: [],
        references: [],
      },
      {
        id: 'u2',
        parentNodeId: 'root',
        label: 'Transactions',
        type: 'concept',
        level: 5,
        summary: '',
        keywords: [],
        references: [{ pageNumber: 12, snippet: 'ACID' }],
      },
      {
        id: 'u1',
        parentNodeId: 'root',
        label: 'Normalization',
        type: 'concept',
        level: 5,
        summary: '',
        keywords: [],
        references: [{ pageNumber: 3, snippet: '1NF' }],
      },
    ];

    const result = finalizeTree(nodes, []);
    expect(result.maxDepth).toBe(1);
    expect(result.nodes.map((n) => n.id)).toEqual(['root', 'u1', 'u2']);
    expect(result.nodes[0]).toMatchObject({
      type: 'subject',
      level: 0,
      pageRange: { start: 3, end: 12 },
    });
    expect(result.nodes[1]).toMatchObject({
      type: 'unit',
      level: 1,
      pageRange: { start: 3, end: 3 },
    });
    expect(result.edges).toEqual([
      { id: 'edge_root__u1', source: 'root', target: 'u1', relation: 'contains' },
      { id: 'edge_root__u2', source: 'root', target: 'u2', relation: 'contains' },
    ]);
  });

  it('breaks a 2-node parent cycle without dropping a node', () => {
    const result = finalizeTree([makeNode('a', 'b'), makeNode('b', 'a')], []);

    expect(result.nodes.map((n) => [n.id, n.parentNodeId, n.level])).toEqual([
      ['a', null, 0],
      ['b', 'a', 1],
    ]);
    expect(edgePairs(result)).toEqual(['a>b']);
    expect(result.maxDepth).toBe(1);
  });

  it('breaks a 3-node parent cycle and keeps the nodes attached to it', () => {
    const result = finalizeTree(
      [
        makeNode('a', 'b'),
        makeNode('b', 'c'),
        makeNode('c', 'a'),
        makeNode('leaf', 'b'),
        makeNode('other', null),
      ],
      [],
    );

    // Only the link that closes the loop is cut: a <- c <- b <- leaf stays intact.
    expect(Object.fromEntries(result.nodes.map((n) => [n.id, n.parentNodeId]))).toEqual({
      a: null,
      b: 'c',
      c: 'a',
      leaf: 'b',
      other: null,
    });
    expect(result.nodes).toHaveLength(5);
    expect(edgePairs(result)).toEqual(['a>c', 'b>leaf', 'c>b']);
    expect(result.maxDepth).toBe(3);
  });

  it('keeps every parent within maxChildrenFallback when it starts with 100+ children', () => {
    const children = Array.from({ length: 120 }, (_, i) => makeNode(`c${i + 1}`, 'root', i + 1));
    const result = finalizeTree([makeNode('root', null), ...children], [], {
      maxChildrenFallback: 10,
    });

    const childCounts = countChildren(result);
    expect(Math.max(...childCounts.values())).toBeLessThanOrEqual(10);

    // Grouping only adds levels: every original child is still there once, in reading order.
    const leaves = result.nodes.filter((n) => !childCounts.has(n.id));
    expect(leaves.map((n) => n.id)).toEqual(children.map((n) => n.id));
    expect(new Set(result.nodes.map((n) => n.id)).size).toBe(result.nodes.length);
    expect(result.nodes[0]).toMatchObject({ id: 'root', pageRange: { start: 1, end: 120 } });
  });

  it('merges a trailing single child into the previous group', () => {
    // 11 children in groups of 5 leave one over: 5 + 5 + 1 becomes 5 + 6.
    const children = Array.from({ length: 11 }, (_, i) => makeNode(`c${i + 1}`, 'root', i + 1));
    const result = finalizeTree([makeNode('root', null), ...children], [], {
      maxChildrenFallback: 10,
    });

    const groups = result.nodes.filter((n) => n.parentNodeId === 'root');
    const childCounts = countChildren(result);
    expect(groups.map((g) => childCounts.get(g.id))).toEqual([5, 6]);
    expect(result.nodes.find((n) => n.id === 'c11')?.parentNodeId).toBe(groups[1].id);
    expect(groups[1].pageRange).toEqual({ start: 6, end: 11 });
  });
});

describe('slugifyFilename', () => {
  it('normalizes labels and falls back to notes.md when empty', () => {
    expect(slugifyFilename('1. B+ Trees & Hashing!')).toBe('1-b-trees-hashing.md');
    expect(slugifyFilename('!!!')).toBe('notes.md');
  });
});
