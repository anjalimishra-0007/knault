// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemePreviewCard } from './ThemePreviewCard';

describe('ThemePreviewCard', () => {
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

  it('renders theme label and subtitle for each variant', () => {
    act(() => {
      root.render(
        <ThemePreviewCard variant="midnight-violet" selected={false} onSelect={vi.fn()} />,
      );
    });

    expect(container.textContent).toContain('Midnight Violet');
    expect(container.textContent).toContain('Deep violet dark surface');
  });

  it('reflects selected vs unselected state and calls onSelect on click', () => {
    const onSelect = vi.fn();

    act(() => {
      root.render(<ThemePreviewCard variant="light" selected={false} onSelect={onSelect} />);
    });

    const inactiveBtn = container.querySelector('button')!;
    expect(inactiveBtn.className).not.toContain('border-indigo-500');
    expect(inactiveBtn.querySelector('svg')).toBeNull();

    act(() => {
      inactiveBtn.click();
    });
    expect(onSelect).toHaveBeenCalledTimes(1);

    act(() => {
      root.render(<ThemePreviewCard variant="dark" selected={true} onSelect={onSelect} />);
    });

    const activeBtn = container.querySelector('button')!;
    expect(activeBtn.className).toContain('border-indigo-500');
    expect(activeBtn.querySelector('svg')).not.toBeNull();
    expect(container.textContent).toContain('Dark');
    expect(container.textContent).toContain('Easy on the eyes');
  });
});
