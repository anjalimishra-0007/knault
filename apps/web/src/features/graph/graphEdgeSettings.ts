import { useSyncExternalStore } from 'react';

export const GRAPH_EDGE_STYLE_STORAGE_KEY = 'knault:graph-edge-style';

export type GraphEdgeStyle = 'default' | 'smoothstep' | 'straight';

export const DEFAULT_GRAPH_EDGE_STYLE: GraphEdgeStyle = 'default';

export interface GraphEdgeStyleOption {
  value: GraphEdgeStyle;
  label: string;
  description: string;
}

export const GRAPH_EDGE_STYLE_OPTIONS: GraphEdgeStyleOption[] = [
  { value: 'default', label: 'Curved', description: 'Smooth bezier curves' },
  { value: 'smoothstep', label: 'Smooth Step', description: 'Rounded right-angle steps' },
  { value: 'straight', label: 'Straight', description: 'Direct straight connectors' },
];

const VALID_STYLES = new Set<GraphEdgeStyle>(['default', 'smoothstep', 'straight']);
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedStyle: GraphEdgeStyle = DEFAULT_GRAPH_EDGE_STYLE;

function parseEdgeStyle(raw: string | null): GraphEdgeStyle {
  if (raw && VALID_STYLES.has(raw as GraphEdgeStyle)) {
    return raw as GraphEdgeStyle;
  }
  return DEFAULT_GRAPH_EDGE_STYLE;
}

export function getGraphEdgeStyle(): GraphEdgeStyle {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_GRAPH_EDGE_STYLE;
  }
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(GRAPH_EDGE_STYLE_STORAGE_KEY);
  } catch {
    return DEFAULT_GRAPH_EDGE_STYLE;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedStyle = parseEdgeStyle(raw);
  }
  return cachedStyle;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function setGraphEdgeStyle(style: GraphEdgeStyle): boolean {
  if (!VALID_STYLES.has(style)) return false;
  cachedRaw = style;
  cachedStyle = style;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GRAPH_EDGE_STYLE_STORAGE_KEY, style);
    } catch {
      // Ignore storage quota / privacy mode errors; keep in-memory state updated.
    }
  }
  notifyListeners();
  return true;
}

export function resetGraphEdgeStyle(): void {
  cachedRaw = null;
  cachedStyle = DEFAULT_GRAPH_EDGE_STYLE;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(GRAPH_EDGE_STYLE_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors.
    }
  }
  notifyListeners();
}

export function subscribeGraphEdgeStyle(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === GRAPH_EDGE_STYLE_STORAGE_KEY || e.key === null) {
      cachedRaw = undefined;
      listener();
    }
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
    }
  };
}

export function useGraphEdgeStyle(): GraphEdgeStyle {
  return useSyncExternalStore(
    subscribeGraphEdgeStyle,
    getGraphEdgeStyle,
    () => DEFAULT_GRAPH_EDGE_STYLE,
  );
}
