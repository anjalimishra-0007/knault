// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

let host: HTMLDivElement;
let root: Root;

function renderModal(isOpen: boolean) {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  act(() =>
    root.render(
      <ConfirmDeleteModal
        isOpen={isOpen}
        title="Delete folder?"
        itemName="Physics notes"
        warningText="This cannot be undone."
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    ),
  );
  return { onConfirm, onCancel };
}

function findButton(text: string): HTMLButtonElement {
  const button = Array.from(host.querySelectorAll('button')).find(
    (btn) => btn.textContent?.trim() === text,
  );
  if (!button) throw new Error(`Button "${text}" not found`);
  return button;
}

describe('ConfirmDeleteModal', () => {
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it('renders nothing when closed', () => {
    renderModal(false);
    expect(host.innerHTML).toBe('');
  });

  it('shows the title, item name and warning in a modal dialog when open', () => {
    renderModal(true);
    const dialog = host.querySelector('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.textContent).toContain('Delete folder?');
    expect(dialog?.textContent).toContain('Physics notes');
    expect(dialog?.textContent).toContain('This cannot be undone.');
  });

  it('calls onConfirm for Yes and onCancel for No', () => {
    const { onConfirm, onCancel } = renderModal(true);
    act(() => findButton('Yes').click());
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();

    act(() => findButton('No').click());
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel when Escape is pressed', () => {
    const { onCancel } = renderModal(true);
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('calls onCancel for a backdrop click but not for a click inside the dialog', () => {
    const { onCancel } = renderModal(true);
    const dialog = host.querySelector<HTMLElement>('[role="dialog"]')!;
    act(() => dialog.click());
    expect(onCancel).not.toHaveBeenCalled();

    const backdrop = dialog.parentElement!;
    act(() => backdrop.click());
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
