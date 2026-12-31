import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useState } from 'react';
import { STRETCH_CUES } from '../services/reminderService';
import type { StretchTimerConfig, StretchTimerState } from '../types';

interface StretchBreakCardProps {
  config: StretchTimerConfig;
  timer: StretchTimerState;
  onToggle: () => void;
  onReset: () => void;
  onSkip: () => void;
  onUpdateConfig: (next: StretchTimerConfig) => void;
}

function formatTimer(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function StretchBreakCard({
  config,
  timer,
  onToggle,
  onReset,
  onSkip,
  onUpdateConfig,
}: StretchBreakCardProps) {
  const [cueIndex, setCueIndex] = useState(0);
  const activeCue = STRETCH_CUES[cueIndex];

  const totalPhaseSec =
    timer.phase === 'work' ? config.workMinutes * 60 : config.breakMinutes * 60;
  const progressPct = Math.min(
    100,
    Math.max(0, Math.round(((totalPhaseSec - timer.remainingSec) / Math.max(1, totalPhaseSec)) * 100))
  );

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Stretch Break Timer
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {config.workMinutes}/{config.breakMinutes} ergonomic rhythm ·{' '}
            {timer.completedCycles} cycle{timer.completedCycles === 1 ? '' : 's'} done
          </p>
        </div>
        <span
          className={`text-xs font-medium whitespace-nowrap ${
            timer.phase === 'break'
              ? 'text-[#0D7A6E] dark:text-teal-400'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          {timer.phase === 'work' ? 'Focus interval' : 'Stretch break'}
        </span>
      </div>

      {/* Countdown readout & progress bar */}
      <div className="space-y-2.5">
        <div className="flex items-end justify-between gap-3">
          <span className="font-mono-tabular text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {formatTimer(timer.remainingSec)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggle}
              aria-label={timer.isRunning ? 'Pause timer' : 'Start timer'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0D7A6E] hover:bg-[#0A645A] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#071413] transition-colors cursor-pointer"
            >
              {timer.isRunning ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4 ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={onSkip}
              title="Switch phase"
              aria-label="Switch phase"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <SkipForward className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onReset}
              title="Reset timer"
              aria-label="Reset timer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              timer.phase === 'break'
                ? 'bg-emerald-600 dark:bg-emerald-400'
                : 'bg-[#0D7A6E] dark:bg-teal-400'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Preset interval selector */}
      <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
        {[
          { work: 25, brk: 5, label: '25 / 5' },
          { work: 45, brk: 5, label: '45 / 5' },
          { work: 60, brk: 10, label: '60 / 10' },
        ].map((opt) => {
          const active =
            config.workMinutes === opt.work && config.breakMinutes === opt.brk;
          return (
            <button
              key={opt.label}
              type="button"
              onClick={() => onUpdateConfig({ workMinutes: opt.work, breakMinutes: opt.brk })}
              className={`flex-1 py-1.5 text-xs font-mono-tabular font-medium rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-white dark:bg-[#1B242B] text-slate-900 dark:text-slate-50 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Rotating micro-stretch cue */}
      <div className="border-t border-slate-100 dark:border-slate-800/90 pt-3 space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-slate-800 dark:text-slate-200">
            {activeCue.name} · {activeCue.duration}
          </span>
          <button
            type="button"
            onClick={() => setCueIndex((i) => (i + 1) % STRETCH_CUES.length)}
            className="text-xs text-[#0D7A6E] dark:text-teal-400 hover:underline underline-offset-4 cursor-pointer"
          >
            Next stretch
          </button>
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {activeCue.instruction}
        </p>
      </div>
    </section>
  );
}
