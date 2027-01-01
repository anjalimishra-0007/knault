import { useState } from 'react';
import {
  GRAPH_LEVEL_OPTIONS,
  getDefaultLevelColor,
  normalizeHexColor,
  resetGraphLevelColors,
  setGraphLevelColor,
  useGraphLevelColors,
} from '../../features/graph/graphColorSettings';

export function GraphTab() {
  const overrides = useGraphLevelColors();
  const [draftHex, setDraftHex] = useState<Partial<Record<number, string>>>({});
  const hasCustomColors = Object.keys(overrides).length > 0;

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
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
            Graph
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Customize node, edge, minimap, and export colors for each hierarchy level. Changes save automatically.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          disabled={!hasCustomColors}
          className="shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          Reset
        </button>
      </div>

      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {GRAPH_LEVEL_OPTIONS.map(({ level, label, description }) => {
          const activeColor = overrides[level] ?? getDefaultLevelColor(level);
          const inputValue = draftHex[level] ?? activeColor;
          const isCustom = Boolean(overrides[level]);

          return (
            <div
              key={level}
              className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900/60 px-4 py-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="inline-block h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: activeColor }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {label}
                  </span>
                  {isCustom && (
                    <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:text-slate-300">
                      Custom
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {description}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label={`${label} color picker`}
                  value={activeColor}
                  onChange={(e) => handleColorPickerChange(level, e.target.value)}
                  className="h-8 w-10 cursor-pointer rounded border border-slate-200 dark:border-slate-700 bg-transparent p-0.5"
                />
                <input
                  type="text"
                  aria-label={`${label} hex color`}
                  value={inputValue}
                  onChange={(e) => handleHexInputChange(level, e.target.value)}
                  onBlur={() => handleHexInputBlur(level)}
                  placeholder={getDefaultLevelColor(level)}
                  spellCheck={false}
                  className="w-24 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2 py-1 font-mono text-xs text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
