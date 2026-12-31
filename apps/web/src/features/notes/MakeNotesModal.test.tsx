// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { MakeNotesModal } from './MakeNotesModal';

function setValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  setter?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function findButton(container: HTMLElement, text: string): HTMLButtonElement {
  const match = Array.from(container.querySelectorAll('button')).find((btn) =>
    btn.textContent?.includes(text),
  );
  if (!match) {
    throw new Error(`Button containing "${text}" not found`);
  }
  return match;
}

describe('MakeNotesModal', () => {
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

  it('renders nothing when closed and displays the topic label when open', () => {
    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={false}
          nodeLabel="Binary Trees"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />,
      );
    });
    expect(container.querySelector('[role="dialog"]')).toBeNull();

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Binary Trees"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />,
      );
    });
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.textContent).toContain('Topic: Binary Trees');
    expect(container.querySelector('#make-notes-prompt')).not.toBeNull();
  });

  it('toggles between Direct offline banner and custom prompt textarea', () => {
    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Process Scheduling"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />,
      );
    });

    act(() => {
      findButton(container, 'Direct').click();
    });
    expect(container.querySelector('#make-notes-prompt')).toBeNull();
    expect(container.textContent).toContain('zero AI calls, instant & offline');

    act(() => {
      findButton(container, 'Detailed').click();
    });
    expect(container.querySelector('#make-notes-prompt')).not.toBeNull();
  });

  it('submits the selected style and trimmed custom prompt', () => {
    const onConfirm = vi.fn();

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Normalization"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    const textarea = container.querySelector<HTMLTextAreaElement>('#make-notes-prompt');
    expect(textarea).not.toBeNull();

    act(() => {
      findButton(container, 'Detailed').click();
      setValue(textarea!, '  Compare 1NF, 2NF, and 3NF in a table  ');
    });

    act(() => {
      findButton(container, 'Generate & Download .md').click();
    });

    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith({
      style: 'detailed',
      customPrompt: 'Compare 1NF, 2NF, and 3NF in a table',
    });
  });

  it('disables actions and ignores Escape and backdrop clicks while generating', () => {
    const onClose = vi.fn();

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Deadlocks"
          isGenerating={true}
          onClose={onClose}
          onConfirm={vi.fn()}
        />,
      );
    });

    const closeBtn = container.querySelector<HTMLButtonElement>('button[aria-label="Close modal"]');
    const cancelBtn = findButton(container, 'Cancel');
    const submitBtn = findButton(container, 'Generating…');
    const backdrop = container.querySelector<HTMLElement>('[role="dialog"]');

    expect(closeBtn?.disabled).toBe(true);
    expect(cancelBtn.disabled).toBe(true);
    expect(submitBtn.disabled).toBe(true);

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      backdrop?.click();
    });

    expect(onClose).not.toHaveBeenCalled();
  });

  it('resets style and custom prompt when reopened', () => {
    const onConfirm = vi.fn();

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Indexing"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    const textarea = container.querySelector<HTMLTextAreaElement>('#make-notes-prompt');
    act(() => {
      findButton(container, 'Short').click();
      setValue(textarea!, 'Keep it brief');
    });

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={false}
          nodeLabel="Indexing"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Indexing"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    act(() => {
      findButton(container, 'Generate & Download .md').click();
    });

    expect(onConfirm).toHaveBeenCalledWith({ style: 'medium', customPrompt: '' });
  });
  it('updates the character counter as the user types', () => {
    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Binary Trees"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={vi.fn()}
        />,
      );
    });

    const textarea = container.querySelector<HTMLTextAreaElement>(
      '#make-notes-prompt',
    );
    const counter = container.querySelector('#make-notes-prompt-counter');

    expect(counter?.textContent).toBe('0 / 2000');

    act(() => {
      setValue(textarea!, 'Hello');
    });

    expect(counter?.textContent).toBe('5 / 2000');

    act(() => {
      setValue(textarea!, '  Hello World  ');
    });

    expect(counter?.textContent).toBe('11 / 2000');

    act(() => {
      setValue(textarea!, '');
    });

    expect(counter?.textContent).toBe('0 / 2000');
  });
  // character limit validation
  it('prevents over-limit submissions and allows prompts at the trimmed character limit', () => {
    const onConfirm = vi.fn();

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Operating Systems"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    const textarea = container.querySelector<HTMLTextAreaElement>(
      '#make-notes-prompt',
    );
    const counter = container.querySelector('#make-notes-prompt-counter');
    const submitBtn = findButton(container, 'Generate & Download .md');

    act(() => {
      setValue(textarea!, 'a'.repeat(2001));
    });

    expect(counter?.textContent).toBe('2001 / 2000');
    expect(textarea?.getAttribute('aria-invalid')).toBe('true');
    expect(submitBtn.disabled).toBe(true);
    expect(container.querySelector('[role="alert"]')?.textContent)
      .toContain('Custom prompt must be at most 2000 characters.');

    act(() => {
      submitBtn.click();
    });

    expect(onConfirm).not.toHaveBeenCalled();

    act(() => {
      setValue(textarea!, `  ${'a'.repeat(2000)}  `);
    });

    expect(counter?.textContent).toBe('2000 / 2000');
    expect(textarea?.getAttribute('aria-invalid')).toBe('false');
    expect(submitBtn.disabled).toBe(false);
    expect(container.querySelector('[role="alert"]')).toBeNull();

    act(() => {
      submitBtn.click();
    });

    expect(onConfirm).toHaveBeenCalledWith({
      style: 'medium',
      customPrompt: 'a'.repeat(2000),
    });
  });
  // Direct mode with an over-limit prompt
  it('allows Direct mode without submitting a hidden over-limit prompt', () => {
    const onConfirm = vi.fn();

    act(() => {
      root.render(
        <MakeNotesModal
          isOpen={true}
          nodeLabel="Database Systems"
          isGenerating={false}
          onClose={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    const textarea = container.querySelector<HTMLTextAreaElement>(
      '#make-notes-prompt',
    );
    const submitBtn = findButton(container, 'Generate & Download .md');

    act(() => {
      setValue(textarea!, 'a'.repeat(2001));
    });

    expect(submitBtn.disabled).toBe(true);

    act(() => {
      findButton(container, 'Direct').click();
    });

    expect(container.querySelector('#make-notes-prompt-counter')).toBeNull();
    expect(submitBtn.disabled).toBe(false);

    act(() => {
      submitBtn.click();
    });

    expect(onConfirm).toHaveBeenCalledWith({
      style: 'direct',
      customPrompt: '',
    });
  });
});
