// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotesEmptyState } from './NotesEmptyState';

describe('NotesEmptyState', () => {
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

  it('renders heading, description, and upload CTA button', () => {
    act(() => {
      root.render(<NotesEmptyState onOpenUpload={vi.fn()} />);
    });

    expect(container.querySelector('h2')?.textContent).toBe('No subject folders yet');
    expect(container.textContent).toContain('Upload content');
    const button = container.querySelector('button');
    expect(button?.textContent?.trim()).toBe('Upload your first PDF');
  });

  it('calls onOpenUpload when the CTA button is clicked', () => {
    const onOpenUpload = vi.fn();
    act(() => {
      root.render(<NotesEmptyState onOpenUpload={onOpenUpload} />);
    });

    const button = container.querySelector('button')!;
    act(() => {
      button.click();
    });

    expect(onOpenUpload).toHaveBeenCalledTimes(1);
  });
});
