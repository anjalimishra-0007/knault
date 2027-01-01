// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GRAPH_DISPLAY_SETTINGS,
  GRAPH_DISPLAY_SETTINGS_STORAGE_KEY,
  getGraphDisplaySettings,
  resetGraphDisplaySettings,
  setGraphDisplaySetting,
  subscribeGraphDisplaySettings,
} from './graphDisplaySettings';

describe('graphDisplaySettings', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetGraphDisplaySettings();
  });

  afterEach(() => {
    resetGraphDisplaySettings();
  });

  it('defaults both MiniMap and Background Grid to enabled', () => {
    expect(getGraphDisplaySettings()).toEqual(DEFAULT_GRAPH_DISPLAY_SETTINGS);
    expect(getGraphDisplaySettings()).toEqual({
      showMiniMap: true,
      showBackgroundGrid: true,
    });
  });

  it('persists toggles in localStorage, notifies subscribers, and resets cleanly', () => {
    const listener = vi.fn();
    const unsub = subscribeGraphDisplaySettings(listener);

    setGraphDisplaySetting('showMiniMap', false);
    expect(getGraphDisplaySettings()).toEqual({
      showMiniMap: false,
      showBackgroundGrid: true,
    });
    expect(listener).toHaveBeenCalledTimes(1);

    setGraphDisplaySetting('showBackgroundGrid', false);
    expect(
      JSON.parse(window.localStorage.getItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY) ?? '{}'),
    ).toEqual({
      showMiniMap: false,
      showBackgroundGrid: false,
    });
    expect(listener).toHaveBeenCalledTimes(2);

    resetGraphDisplaySettings();
    expect(window.localStorage.getItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY)).toBeNull();
    expect(getGraphDisplaySettings()).toEqual(DEFAULT_GRAPH_DISPLAY_SETTINGS);
    expect(listener).toHaveBeenCalledTimes(3);

    unsub();
  });

  it('falls back safely when localStorage contains malformed or partial data', () => {
    window.localStorage.setItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY, 'not-json');
    resetGraphDisplaySettings();
    window.localStorage.setItem(GRAPH_DISPLAY_SETTINGS_STORAGE_KEY, '{broken');
    expect(getGraphDisplaySettings()).toEqual(DEFAULT_GRAPH_DISPLAY_SETTINGS);

    window.localStorage.setItem(
      GRAPH_DISPLAY_SETTINGS_STORAGE_KEY,
      JSON.stringify({ showMiniMap: false, showBackgroundGrid: 'yes' }),
    );
    // Re-trigger cache read via storage event
    window.dispatchEvent(
      new StorageEvent('storage', { key: GRAPH_DISPLAY_SETTINGS_STORAGE_KEY }),
    );
    expect(getGraphDisplaySettings()).toEqual({
      showMiniMap: false,
      showBackgroundGrid: true,
    });
  });
});
