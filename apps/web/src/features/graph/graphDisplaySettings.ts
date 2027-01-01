import { useSyncExternalStore } from 'react';

export const GRAPH_DISPLAY_SETTINGS_STORAGE_KEY = 'knault:graph-display-settings';

export interface GraphDisplaySettings {
  showMiniMap: boolean;
  showBackgroundGrid: boolean;
}

export const DEFAULT_GRAPH_DISPLAY_SETTINGS: GraphDisplaySettings = {
  showMiniMap: true,
  showBackgroundGrid: true,
};

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedSettings: GraphDisplaySettings = DEFAULT_GRAPH_DISPLAY_SETTINGS;

function parseDisplaySettings(raw: string | null): GraphDisplaySettings {
  if (!raw) return DEFAULT_GRAPH_DISPLAY_SETTINGS;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return DEFAULT_GRAPH_DISPLAY_SETTINGS;
    }
    const obj = parsed as Record<string, unknown>;
    return {
      showMiniMap:
        typeof obj.showMiniMap === 'boolean'
          ? obj.showMiniMap
          : DEFAULT_GRAPH_DISPLAY_SETTINGS.showMiniMap,
      showBackgroundGrid:
        typeof obj.showBackgroundGrid === 'boolean'
          ? obj.showBackgroundGrid
          : DEFAULT_GRAPH_DISPLAY_SETTINGS.showBackgroundGrid,
    };
  } catch {
    return DEFAULT_GRAPH_DISPLAY_SETTINGS;
  }
}

export function getGraphDisplaySettings(): GraphDisplaySettings {
  if (typeof window === 'undefined' || !window.localStorage) {
    return DEFAULT_GRAPH_DISPLAY_SETTINGS;
  }
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY);
  } catch {
    return DEFAULT_GRAPH_DISPLAY_SETTINGS;
  }
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedSettings = parseDisplaySettings(raw);
  }
  return cachedSettings;
}

function notifyListeners() {
  for (const listener of listeners) {
    listener();
  }
}

export function setGraphDisplaySetting<K extends keyof GraphDisplaySettings>(
  key: K,
  value: GraphDisplaySettings[K],
): void {
  const current = getGraphDisplaySettings();
  const next: GraphDisplaySettings = { ...current, [key]: value };
  const serialized = JSON.stringify(next);
  cachedRaw = serialized;
  cachedSettings = next;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY, serialized);
    } catch {
      // Ignore storage quota / privacy mode errors; keep in-memory state updated.
    }
  }
  notifyListeners();
}

export function resetGraphDisplaySettings(): void {
  cachedRaw = null;
  cachedSettings = DEFAULT_GRAPH_DISPLAY_SETTINGS;
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors.
    }
  }
  notifyListeners();
}

export function subscribeGraphDisplaySettings(listener: () => void): () => void {
  listeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === GRAPH_DISPLAY_SETTINGS_STORAGE_KEY || e.key === null) {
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

export function useGraphDisplaySettings(): GraphDisplaySettings {
  return useSyncExternalStore(
    subscribeGraphDisplaySettings,
    getGraphDisplaySettings,
    () => DEFAULT_GRAPH_DISPLAY_SETTINGS,
  );
}
