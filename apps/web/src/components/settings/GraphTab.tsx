import { useState } from 'react';
import {
  GRAPH_LEVEL_OPTIONS,
  getDefaultLevelColor,
  normalizeHexColor,
  resetGraphLevelColors,
  setGraphLevelColor,
  useGraphLevelColors,
} from '../../features/graph/graphColorSettings';

import {
  DEFAULT_GRAPH_DISPLAY_SETTINGS,
  resetGraphDisplaySettings,
  setGraphDisplaySetting,
  useGraphDisplaySettings,
} from '../../features/graph/graphDisplaySettings';

export function GraphTab() {
  const overrides = useGraphLevelColors();
  const displaySettings = useGraphDisplaySettings();
  const [draftHex, setDraftHex] = useState<Partial<Record<number, string>>>({});
  const [isNodeColorOpen, setIsNodeColorOpen] = useState(false);
  const [isCanvasDisplayOpen, setIsCanvasDisplayOpen] = useState(false);
  const customCount = Object.keys(overrides).length;
  const hasCustomDisplay =
    displaySettings.showMiniMap !== DEFAULT_GRAPH_DISPLAY_SETTINGS.showMiniMap ||
    displaySettings.showBackgroundGrid !== DEFAULT_GRAPH_DISPLAY_SETTINGS.showBackgroundGrid;
  const hasCustomSettings = customCount > 0 || hasCustomDisplay;
  const hasCustomColors = customCount > 0;

  function handleColorPickerChange(level: number, value: string) {
    setDraftHex((prev) => ({ ...prev, [level]: value }));
    setGraphLevelColor(level, value);
  }

  function handleHexInputChange(level: number, value: string) {
    setDraftHex((prev) => ({ ...prev, [level]: value }));
    const normalized = normalizeHexColor(value);
    if (normalized) {
      setGraphLevelColor(level, normalized);
    }
  }

  function handleHexInputBlur(level: number) {
    setDraftHex((prev) => {
      const next = { ...prev };
      delete next[level];
      return next;
    });
  }

  function handleReset() {
    setDraftHex({});
    resetGraphLevelColors();
    resetGraphDisplaySettings();
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Graph
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Configure node, edge, minimap, and export appearance. Changes save automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={!hasCustomSettings}
          className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          Reset
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/60">
        <button
          type="button"
          aria-expanded={isNodeColorOpen}
          aria-controls="graph-node-color-panel"
          onClick={() => setIsNodeColorOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Node Color
              </span>
              {hasCustomColors && (
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                  {customCount} custom
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Levels 0–6+ custom palette overrides
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1" aria-hidden="true">
              {GRAPH_LEVEL_OPTIONS.map(({ level }) => (
                <span
                  key={level}
                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                  style={{ backgroundColor: overrides[level] ?? getDefaultLevelColor(level) }}
                />
              ))}
            </div>
            <svg
              className={`h-4 w-4 text-slate-400 transition-transform ${
                isNodeColorOpen ? 'rotate-180' : ''
              }`}
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path d="M5 7.5L10 12.5L15 7.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
        </button>

        {isNodeColorOpen && (
          <div
            id="graph-node-color-panel"
            className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800"
          >
            {GRAPH_LEVEL_OPTIONS.map(({ level, label, description }) => {
              const activeColor = overrides[level] ?? getDefaultLevelColor(level);
              const inputValue = draftHex[level] ?? activeColor;
              const isCustom = Boolean(overrides[level]);

              return (
                <div
                  key={level}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border border-black/15"
                      style={{ backgroundColor: activeColor }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                          {label}
                        </span>
                        {isCustom && (
                          <span className="rounded bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-[9px] font-medium text-slate-600 dark:text-slate-300">
                            Custom
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                        {description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label={`${label} color picker`}
                      value={activeColor}
                      onChange={(e) => handleColorPickerChange(level, e.target.value)}
                      className="h-7 w-8 cursor-pointer rounded border border-slate-200 dark:border-slate-700 bg-transparent p-0.5"
                    />
                    <input
                      type="text"
                      aria-label={`${label} hex color`}
                      value={inputValue}
                      onChange={(e) => handleHexInputChange(level, e.target.value)}
                      onBlur={() => handleHexInputBlur(level)}
                      placeholder={getDefaultLevelColor(level)}
                      spellCheck={false}
                      className="w-20 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-1.5 py-1 font-mono text-[11px] text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-white dark:bg-slate-900/60">
        <button
          type="button"
          aria-expanded={isCanvasDisplayOpen}
          aria-controls="graph-canvas-display-panel"
          onClick={() => setIsCanvasDisplayOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Canvas Display
              </span>
              {hasCustomDisplay && (
                <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                  Custom
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Show or hide the MiniMap and background grid
            </p>
          </div>
          <svg
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
              isCanvasDisplayOpen ? 'rotate-180' : ''
            }`}
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            aria-hidden="true"
          >
            <path d="M5 7.5L10 12.5L15 7.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>

        {isCanvasDisplayOpen && (
          <div
            id="graph-canvas-display-panel"
            className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800"
          >
            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-slate-900 dark:text-slate-100">
                  Show MiniMap
                </span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  Corner overview navigator for large graphs
                </span>
              </div>
              <input
                type="checkbox"
                aria-label="Show MiniMap"
                checked={displaySettings.showMiniMap}
                onChange={(e) => setGraphDisplaySetting('showMiniMap', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500/40 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-xs font-medium text-slate-900 dark:text-slate-100">
                  Show Background Grid
                </span>
                <span className="block text-[10px] text-slate-500 dark:text-slate-400">
                  Dotted canvas grid behind graph nodes
                </span>
              </div>
              <input
                type="checkbox"
                aria-label="Show Background Grid"
                checked={displaySettings.showBackgroundGrid}
                onChange={(e) => setGraphDisplaySetting('showBackgroundGrid', e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-blue-600 focus:ring-blue-500/40 cursor-pointer"
              />
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
