import {
  AlertCircle,
  BellOff,
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  FlipHorizontal,
  Play,
  ShieldCheck,
  Square,
  X,
} from 'lucide-react';
import type { RefObject } from 'react';
import type {
  ActiveReminder,
  DemoPreset,
  MonitoringMode,
  PostureEvaluation,
} from '../types';

interface LiveMonitorStageProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  mode: MonitoringMode;
  modelLoading: boolean;
  cameraError: string | null;
  demoPreset: DemoPreset;
  activeDemoLabel: string;
  showOverlay: boolean;
  mirrored: boolean;
  evaluation: PostureEvaluation;
  isCalibrating: boolean;
  calibrationSecondsLeft: number;
  activeReminder: ActiveReminder | null;
  isSnoozed: boolean;
  unhealthyStreakSec: number;
  warningThresholdSec: number;
  onStartWebcam: () => void;
  onStartDemo: () => void;
  onStop: () => void;
  onChangeDemoPreset: (preset: DemoPreset) => void;
  onToggleOverlay: () => void;
  onToggleMirrored: () => void;
  onCancelCalibration: () => void;
  onSnooze: () => void;
  onClearSnooze: () => void;
  onDismissReminder: () => void;
}

const DEMO_PRESETS: { id: DemoPreset; label: string }[] = [
  { id: 'auto_cycle', label: 'Auto cycle' },
  { id: 'aligned', label: 'Aligned' },
  { id: 'forward_head', label: 'Forward head' },
  { id: 'slouched', label: 'Slouched' },
  { id: 'leaning', label: 'Leaning' },
  { id: 'away', label: 'Away' },
];

export function LiveMonitorStage({
  videoRef,
  canvasRef,
  mode,
  modelLoading,
  cameraError,
  demoPreset,
  activeDemoLabel,
  showOverlay,
  mirrored,
  evaluation,
  isCalibrating,
  calibrationSecondsLeft,
  activeReminder,
  isSnoozed,
  unhealthyStreakSec,
  warningThresholdSec,
  onStartWebcam,
  onStartDemo,
  onStop,
  onChangeDemoPreset,
  onToggleOverlay,
  onToggleMirrored,
  onCancelCalibration,
  onSnooze,
  onClearSnooze,
  onDismissReminder,
}: LiveMonitorStageProps) {
  const showStreakBar =
    mode !== 'idle' &&
    !isCalibrating &&
    unhealthyStreakSec >= 3 &&
    evaluation.state !== 'Away / No Person';

  const streakRatio = Math.min(
    100,
    Math.round((unhealthyStreakSec / Math.max(1, warningThresholdSec)) * 100)
  );

  return (
    <section
      aria-label="Live posture monitor"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] overflow-hidden"
    >
      {/* Top toolbar inside monitor stage */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2">
          {mode === 'idle' ? (
            <>
              <button
                type="button"
                onClick={onStartWebcam}
                disabled={modelLoading}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0D7A6E] hover:bg-[#0A645A] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#071413] px-4 py-2 text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Camera className="h-4 w-4" />
                {modelLoading ? 'Loading model…' : 'Start webcam'}
              </button>
              <button
                type="button"
                onClick={onStartDemo}
                disabled={modelLoading}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#19232A] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Play className="h-3.5 w-3.5" />
                Demo mode
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onStop}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
              >
                <Square className="h-3.5 w-3.5" />
                Stop monitor
              </button>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={mode === 'demo' ? onStartWebcam : onStartDemo}
                  className="px-2.5 py-1 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {mode === 'demo' ? 'Switch to webcam' : 'Switch to demo'}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Viewport overlay utility buttons */}
        <div className="flex items-center gap-2">
          {mode === 'webcam' && (
            <button
              type="button"
              onClick={onToggleMirrored}
              title={mirrored ? 'Unmirror video' : 'Mirror video'}
              aria-label={mirrored ? 'Unmirror video' : 'Mirror video'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FlipHorizontal className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{mirrored ? 'Mirrored' : 'Standard'}</span>
            </button>
          )}
          {mode !== 'idle' && (
            <button
              type="button"
              onClick={onToggleOverlay}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {showOverlay ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Skeleton on</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Skeleton off</span>
                </>
              )}
            </button>
          )}
          {isSnoozed && (
            <button
              type="button"
              onClick={onClearSnooze}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 cursor-pointer whitespace-nowrap"
            >
              <BellOff className="h-3.5 w-3.5" />
              Snoozed · Resume
            </button>
          )}
        </div>
      </div>

      {/* Video & synced skeleton canvas viewport */}
      <div className="relative aspect-[16/10] w-full bg-[#EDF1F3] dark:bg-[#0D1418] overflow-hidden">
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-200 ${
            mode === 'webcam' ? 'opacity-100' : 'opacity-0 pointer-events-none'
          } ${mirrored ? '-scale-x-100' : ''}`}
        />

        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full pointer-events-none"
        />

        {/* Idle empty state */}
        {mode === 'idle' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center">
            {cameraError ? (
              <div className="max-w-md space-y-4">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300">
                  <CameraOff className="h-6 w-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Camera unavailable
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {cameraError}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onStartWebcam}
                    className="rounded-lg bg-[#0D7A6E] hover:bg-[#0A645A] text-white px-4 py-2 text-sm font-medium cursor-pointer transition-colors"
                  >
                    Retry camera
                  </button>
                  <button
                    type="button"
                    onClick={onStartDemo}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#19232A] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 px-4 py-2 text-sm font-medium cursor-pointer transition-colors"
                  >
                    Try Demo mode
                  </button>
                </div>
              </div>
            ) : (
              <div className="max-w-md space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-slate-300/80 dark:border-slate-700 bg-white dark:bg-[#151D22] text-[#0D7A6E] dark:text-teal-400">
                  <Camera className="h-6 w-6" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    Sit naturally, monitor in real time
                  </h2>
                  <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    Position your camera at eye level with your head and shoulders centered.
                    No camera nearby? Explore the full monitor with simulated pose data.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={onStartWebcam}
                    disabled={modelLoading}
                    className="rounded-lg bg-[#0D7A6E] hover:bg-[#0A645A] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#071413] px-5 py-2.5 text-sm font-medium cursor-pointer transition-colors disabled:opacity-60"
                  >
                    {modelLoading ? 'Initializing MediaPipe…' : 'Enable webcam'}
                  </button>
                  <button
                    type="button"
                    onClick={onStartDemo}
                    disabled={modelLoading}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#19232A] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 px-5 py-2.5 text-sm font-medium cursor-pointer transition-colors"
                  >
                    Launch Demo mode
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Active demo indicator caption */}
        {mode === 'demo' && !isCalibrating && (
          <div className="absolute top-3 left-3 flex items-center gap-2 rounded-md bg-white/88 dark:bg-[#0B1013]/85 backdrop-blur-sm border border-slate-200/80 dark:border-slate-700/80 px-2.5 py-1 text-xs text-slate-700 dark:text-slate-200">
            <span className="font-medium">Simulated pose</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span className="font-mono-tabular">{activeDemoLabel}</span>
          </div>
        )}

        {/* Live guidance scrim at bottom of viewport */}
        {mode !== 'idle' && !isCalibrating && !activeReminder && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent px-4 pt-10 pb-3">
            <div className="flex flex-wrap items-end justify-between gap-2 text-white">
              <p className="text-xs sm:text-sm font-medium leading-snug max-w-xl">
                {evaluation.primaryIssue}
              </p>
              {showStreakBar && (
                <div className="flex items-center gap-2.5 min-w-[160px]">
                  <span className="font-mono-tabular text-xs text-amber-200 whitespace-nowrap">
                    Strain {unhealthyStreakSec}s
                  </span>
                  <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/25">
                    <div
                      className="h-full rounded-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${streakRatio}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Calibration 10-second countdown overlay */}
        {isCalibrating && (
          <div className="absolute inset-0 bg-slate-950/45 backdrop-blur-[2px] flex items-center justify-center p-4">
            <div className="max-w-sm w-full rounded-xl bg-white/95 dark:bg-[#131A1F]/95 border border-slate-200 dark:border-slate-700 p-6 text-center shadow-lg space-y-3">
              <p className="text-xs font-medium text-[#0D7A6E] dark:text-teal-400">
                Capturing personal baseline
              </p>
              <div className="font-mono-tabular text-5xl font-semibold text-slate-900 dark:text-slate-50">
                {calibrationSecondsLeft}
                <span className="text-lg font-normal text-slate-400 ml-1">s</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sit in your relaxed, upright neutral posture and look comfortably straight ahead.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={onCancelCalibration}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 underline underline-offset-4 cursor-pointer"
                >
                  Cancel calibration
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Non-intrusive Reminder HUD banner */}
        {activeReminder && !isCalibrating && (
          <div
            role="status"
            aria-live="polite"
            className="absolute inset-x-3 bottom-3 sm:inset-x-4 sm:bottom-4 rounded-xl border bg-white/96 dark:bg-[#131A1F]/96 backdrop-blur-md p-4 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-amber-300/80 dark:border-amber-700/70"
          >
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  activeReminder.level === 'alert'
                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                    : 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300'
                }`}
              >
                <AlertCircle className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {activeReminder.title}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                  {activeReminder.message}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={onSnooze}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Snooze (10m)
              </button>
              <button
                type="button"
                onClick={onDismissReminder}
                aria-label="Dismiss reminder"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Demo mode pose scenario selector */}
      {mode === 'demo' && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#10161B]">
          <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Simulated scenario
          </span>
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {DEMO_PRESETS.map((preset) => {
              const active = demoPreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeDemoPreset(preset.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-white dark:bg-[#1B242B] text-slate-900 dark:text-slate-50 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Privacy notice footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5 py-2.5 border-t border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-[#0D7A6E] dark:text-teal-400 shrink-0" />
          <span>
            All processing runs locally in your browser; no video frames are uploaded.
          </span>
        </div>
        {mode !== 'idle' && evaluation.state !== 'Away / No Person' && (
          <span className="font-mono-tabular text-[11px]">
            Confidence {Math.round(evaluation.metrics.confidence * 100)}%
            {evaluation.metrics.hipsVisible ? ' · Full torso' : ' · Upper body'}
          </span>
        )}
      </div>
    </section>
  );
}
