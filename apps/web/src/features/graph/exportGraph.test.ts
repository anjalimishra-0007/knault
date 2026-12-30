// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KnowledgeGraph } from '@knowledge-vault/shared';
import { exportGraphAsHtml } from './exportGraph';
import { EXPORT_PALETTE, NODE_COLOR_PALETTE, ROOT_NODE_COLOR, getNodeColorTheme } from './treeNodeTheme';

describe('export palette (#4)', () => {
  it('gives every depth its own palette entry and wraps after the tenth', () => {
    expect(NODE_COLOR_PALETTE.length).toBeGreaterThanOrEqual(10);
    for (let depth = 1; depth <= 12; depth += 1) {
      expect(getNodeColorTheme(depth, depth - 1)).toBe(
        NODE_COLOR_PALETTE[(depth - 1) % NODE_COLOR_PALETTE.length],
      );
    }
    expect(getNodeColorTheme(0, -1)).toBe(ROOT_NODE_COLOR);
  });

  it('keeps a distinct fill and border per level, so a PNG box and the edge into it can be matched', () => {
    const boxes = NODE_COLOR_PALETTE.map(
      (theme) =>
        `${theme.shades.lightBg}${theme.shades.darkBg}${theme.shades.lightBorder}${theme.shades.darkBorder}`,
    );
    expect(new Set(boxes).size).toBe(NODE_COLOR_PALETTE.length);
    for (const theme of NODE_COLOR_PALETTE) {
      expect(theme.shades.lightBorder).not.toBe(theme.shades.lightBg);
      expect(theme.shades.darkBorder).not.toBe(theme.shades.darkBg);
      expect(theme.edge).toMatch(/^#[0-9a-f]{6}$/);
      expect(theme.shades.accent).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});

describe('HTML export palette (#4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('embeds the shared palette instead of a private copy', async () => {
    let captured: Blob | null = null;
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn((blob: Blob) => {
      captured = blob;
      return 'blob:graph';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const graph: KnowledgeGraph = {
      folderId: 'f1',
      folderName: 'Demo',
      nodes: [
        {
          id: 'root',
          parentNodeId: null,
          label: 'Root',
          type: 'subject',
          level: 0,
          summary: '',
          keywords: [],
          references: [],
        },
      ],
      edges: [],
    };

    try {
      exportGraphAsHtml(graph);
    } finally {
      click.mockRestore();
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    }

    expect(captured).not.toBeNull();
    const html = await captured!.text();
    expect(html).toContain(`const PALETTE = ${JSON.stringify(EXPORT_PALETTE)};`);
    expect(EXPORT_PALETTE).toHaveLength(NODE_COLOR_PALETTE.length);
  });
});
