import { Moon, Sun } from 'lucide-react';
import type { MonitoringMode, PostureState } from '../types';

interface TopStatusBarProps {
  mode: MonitoringMode;
  score: number;
  state: PostureState;
  isCalibrated: boolean;
  fps: number;
  latencyMs: number;
  isDark: boolean;
  onToggleTheme: () => void;
}

function getStateStyle(state: PostureState, mode: MonitoringMode) {
  if (mode === 'idle') {
    return {
      text: 'text-slate-600 dark:text-slate-400',
      dot: 'bg-slate-400 dark:bg-slate-500',
      bg: 'bg-slate-100 dark:bg-slate-800/70',
      label: 'Standby',
    };
  }
  switch (state) {
    case 'Aligned':
      return {
        text: 'text-emerald-700 dark:text-emerald-300',
        dot: 'bg-emerald-600 dark:bg-emerald-400',
        bg: 'bg-emerald-50 dark:bg-emerald-950/50',
        label: 'Aligned',
      };
    case 'Mild Drift':
      return {
        text: 'text-amber-700 dark:text-amber-300',
        dot: 'bg-amber-500 dark:bg-amber-400',
        bg: 'bg-amber-50 dark:bg-amber-950/50',
        label: 'Mild Drift',
      };
    case 'Forward Head':
    case 'Slouched':
    case 'Leaning':
      return {
        text: 'text-rose-700 dark:text-rose-300',
        dot: 'bg-rose-600 dark:bg-rose-400',
        bg: 'bg-rose-50 dark:bg-rose-950/50',
        label: state,
      };
    default:
      return {
        text: 'text-slate-600 dark:text-slate-400',
        dot: 'bg-slate-400 dark:bg-slate-500',
        bg: 'bg-slate-100 dark:bg-slate-800/70',
        label: 'Away / No Person',
      };
  }
}

export function TopStatusBar({
  mode,
  score,
  state,
  isCalibrated,
  fps,
  latencyMs,
  isDark,
  onToggleTheme,
}: TopStatusBarProps) {
  const pill = getStateStyle(state, mode);
  const showScore = mode !== 'idle' && state !== 'Away / No Person';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F6F8F9]/92 dark:bg-[#0B1013]/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 px-4 sm:px-6 h-16">
        {/* Brand mark */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="text-[19px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap">
            PostureSense
          </span>
        </div>

        {/* Live telemetry center strip */}
        <div className="flex items-center gap-3 sm:gap-5 overflow-x-auto no-scrollbar py-1">
          <div className="flex items-baseline gap-2 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
              Posture score
            </span>
            <span className="font-mono-tabular text-lg font-semibold text-slate-900 dark:text-slate-50">
              {showScore ? score : '—'}
            </span>
            <span className="font-mono-tabular text-xs text-slate-400 dark:text-slate-500">
              /100
            </span>
          </div>

          <span className="h-4 w-px bg-slate-200 dark:bg-slate-800 shrink-0" aria-hidden="true" />

          {/* Current live state pill (explicitly requested by prompt) */}
          <span
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${pill.bg} ${pill.text}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${pill.dot}`} aria-hidden="true" />
            {pill.label}
          </span>

          <span className="h-4 w-px bg-slate-200 dark:bg-slate-800 hidden md:inline-block shrink-0" aria-hidden="true" />

          {/* Calibration & FPS unboxed metadata */}
          <div className="hidden md:flex items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            <span>{isCalibrated ? 'Personal baseline' : 'Default profile'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              {mode === 'idle' ? '0 fps' : `${fps} fps · ${latencyMs} ms`}
            </span>
          </div>
        </div>

        {/* Theme toggle */}
        <button
          type="button"
          onClick={onToggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D7A6E] dark:focus-visible:ring-teal-400"
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </header>
  );
}
