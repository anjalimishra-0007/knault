// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VaultDocument } from '@knowledge-vault/shared';
import { formatFileSize, formatShortDate } from '../../lib/format';
import { DocumentRow } from './DocumentRow';

function makeDoc(overrides: Partial<VaultDocument> = {}): VaultDocument {
  return {
    id: 'doc-1',
    folderId: 'folder-1',
    name: 'algorithms-unit-1.pdf',
    size: 2048,
    pageCount: 12,
    chunkCount: 34,
    status: 'ready',
    uploadedAt: '2026-08-10T10:00:00.000Z',
    ...overrides,
  };
}

describe('DocumentRow', () => {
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

  it('renders document name, badge, formatted metadata, and ready status', () => {
    const doc = makeDoc();
    act(() => {
      root.render(<DocumentRow doc={doc} onRequestDelete={vi.fn()} />);
    });

    expect(container.textContent).toContain('PDF');
    expect(container.textContent).toContain(doc.name);
    expect(container.textContent).toContain(formatFileSize(doc.size));
    expect(container.textContent).toContain('12 pages');
    expect(container.textContent).toContain('34 chunks');
    expect(container.textContent).toContain(formatShortDate(doc.uploadedAt));
    expect(container.textContent).toContain('ready');
    expect(container.innerHTML).toContain('emerald');
  });

  it('renders failed status and error message when provided', () => {
    const doc = makeDoc({
      name: 'notes.docx',
      status: 'failed',
      errorMessage: 'Corrupted archive',
      pageCount: undefined,
      chunkCount: undefined,
    });

    act(() => {
      root.render(<DocumentRow doc={doc} onRequestDelete={vi.fn()} />);
    });

    expect(container.textContent).toContain('DOCX');
    expect(container.textContent).toContain('failed');
    expect(container.textContent).toContain('Corrupted archive');
    expect(container.innerHTML).toContain('rose');
  });

  it('calls onRequestDelete with the document when remove button is clicked', () => {
    const doc = makeDoc();
    const onRequestDelete = vi.fn();

    act(() => {
      root.render(<DocumentRow doc={doc} onRequestDelete={onRequestDelete} />);
    });

    const removeBtn = container.querySelector<HTMLButtonElement>(
      `button[aria-label="Remove ${doc.name}"]`,
    )!;
    act(() => {
      removeBtn.click();
    });

    expect(onRequestDelete).toHaveBeenCalledTimes(1);
    expect(onRequestDelete).toHaveBeenCalledWith(doc);
  });
});
