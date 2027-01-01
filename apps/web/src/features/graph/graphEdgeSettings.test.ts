// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GRAPH_EDGE_STYLE,
  GRAPH_EDGE_STYLE_STORAGE_KEY,
  getGraphEdgeStyle,
  resetGraphEdgeStyle,
  setGraphEdgeStyle,
  subscribeGraphEdgeStyle,
  type GraphEdgeStyle,
} from './graphEdgeSettings';

describe('graphEdgeSettings', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetGraphEdgeStyle();
  });

  afterEach(() => {
    resetGraphEdgeStyle();
  });

  it('defaults to curved (default) edge style', () => {
    expect(DEFAULT_GRAPH_EDGE_STYLE).toBe('default');
    expect(getGraphEdgeStyle()).toBe('default');
  });

  it('persists valid edge styles, rejects invalid values, notifies subscribers, and resets', () => {
    const listener = vi.fn();
    const unsub = subscribeGraphEdgeStyle(listener);

    expect(setGraphEdgeStyle('smoothstep')).toBe(true);
    expect(window.localStorage.getItem(GRAPH_EDGE_STYLE_STORAGE_KEY)).toBe('smoothstep');
    expect(getGraphEdgeStyle()).toBe('smoothstep');
    expect(listener).toHaveBeenCalledTimes(1);

    expect(setGraphEdgeStyle('straight')).toBe(true);
    expect(getGraphEdgeStyle()).toBe('straight');
    expect(listener).toHaveBeenCalledTimes(2);

    expect(setGraphEdgeStyle('zigzag' as GraphEdgeStyle)).toBe(false);
    expect(getGraphEdgeStyle()).toBe('straight');
    expect(listener).toHaveBeenCalledTimes(2);

    resetGraphEdgeStyle();
    expect(window.localStorage.getItem(GRAPH_EDGE_STYLE_STORAGE_KEY)).toBeNull();
    expect(getGraphEdgeStyle()).toBe('default');
    expect(listener).toHaveBeenCalledTimes(3);

    unsub();
  });

  it('falls back to default for unrecognized stored values', () => {
    window.localStorage.setItem(GRAPH_EDGE_STYLE_STORAGE_KEY, 'unknown-edge');
    window.dispatchEvent(new StorageEvent('storage', { key: GRAPH_EDGE_STYLE_STORAGE_KEY }));
    expect(getGraphEdgeStyle()).toBe('default');
  });
});
