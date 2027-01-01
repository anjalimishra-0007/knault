// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RagSearchMatch } from '../../lib/api';
import { GraphSearchMatches } from './GraphSearchMatches';

function makeMatch(overrides: Partial<RagSearchMatch> = {}): RagSearchMatch {
  return {
    id: 'match-1',
    text: 'Semaphores coordinate concurrent process access.',
    distance: 0.12,
    metadata: {
      folderId: 'folder-1',
      documentId: 'doc-1',
      documentName: 'os-notes.pdf',
      pageNumber: 7,
      chunkIndex: 2,
      heading: 'Synchronization',
    },
    ...overrides,
  };
}

describe('GraphSearchMatches', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeAll(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('renders empty message when there are no matches', () => {
    const onClear = vi.fn();
    act(() => {
      root.render(
        <GraphSearchMatches results={[]} onClear={onClear} onOpenPage={vi.fn()} />,
      );
    });

    expect(container.textContent).toContain('Search Matches (0)');
    expect(container.textContent).toContain('No matching chunks found.');

    const clearBtn = Array.from(container.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Clear',
    )!;
    act(() => {
      clearBtn.click();
    });
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('renders matches and calls onOpenPage with the selected match page number', () => {
    const onOpenPage = vi.fn();
    const results = [
      makeMatch({ id: 'm1' }),
      makeMatch({
        id: 'm2',
        text: 'Banker algorithm avoids deadlock states.',
        metadata: {
          folderId: 'folder-1',
          documentId: 'doc-2',
          documentName: 'deadlock.pdf',
          pageNumber: 14,
          chunkIndex: 0,
          heading: 'Deadlocks',
        },
      }),
    ];

    act(() => {
      root.render(
        <GraphSearchMatches results={results} onClear={vi.fn()} onOpenPage={onOpenPage} />,
      );
    });

    expect(container.textContent).toContain('Search Matches (2)');
    expect(container.textContent).toContain('os-notes.pdf');
    expect(container.textContent).toContain('p. 7');
    expect(container.textContent).toContain('deadlock.pdf');
    expect(container.textContent).toContain('p. 14');

    const secondMatchBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('deadlock.pdf'),
    )!;
    act(() => {
      secondMatchBtn.click();
    });

    expect(onOpenPage).toHaveBeenCalledTimes(1);
    expect(onOpenPage).toHaveBeenCalledWith(14);
  });
});
