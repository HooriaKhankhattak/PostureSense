import { Bell, RotateCcw, SlidersHorizontal, Volume2, VolumeX } from 'lucide-react';
import type {
  BaselineProfile,
  MonitoringMode,
  PostureEvaluation,
  ReminderConfig,
  SessionProfile,
} from '../types';
import { getFatigueInsight } from '../services/baselineLearner';

interface CalibrationAndLearningPanelProps {
  mode: MonitoringMode;
  baseline: BaselineProfile;
  evaluation: PostureEvaluation;
  sessionProfile: SessionProfile;
  isCalibrating: boolean;
  calibrationNotice: string | null;
  reminderConfig: ReminderConfig;
  notificationPermission: NotificationPermission | 'unsupported';
  isSnoozed: boolean;
  onStartCalibration: () => void;
  onResetBaseline: () => void;
  onChangeReminderConfig: (next: ReminderConfig) => void;
  onToggleNotifications: () => void;
  onTestChime: () => void;
  onSnooze: () => void;
  onClearSnooze: () => void;
}

export function CalibrationAndLearningPanel({
  mode,
  baseline,
  evaluation,
  sessionProfile,
  isCalibrating,
  calibrationNotice,
  reminderConfig,
  notificationPermission,
  isSnoozed,
  onStartCalibration,
  onResetBaseline,
  onChangeReminderConfig,
  onToggleNotifications,
  onTestChime,
  onSnooze,
  onClearSnooze,
}: CalibrationAndLearningPanelProps) {
  const isLive = mode !== 'idle' && evaluation.state !== 'Away / No Person';
  const fatigueInsight = getFatigueInsight(sessionProfile);

  const calibratedDate = baseline.calibratedAt
    ? new Date(baseline.calibratedAt).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const sensitivityLabel =
    sessionProfile.adaptiveSensitivity < 0.92
      ? 'Tightened (repeated slouching)'
      : sessionProfile.adaptiveSensitivity > 1.08
      ? 'Relaxed (micro-shifts absorbed)'
      : 'Balanced';

  return (
    <div className="space-y-4">
      {/* Calibration & Baseline vs. Current */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Personal Baseline Calibration
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {baseline.isCalibrated ? 'Custom' : 'Default'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Capture 10 seconds of your relaxed, upright posture so thresholds adapt to your chair and camera angle.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onStartCalibration}
            disabled={isCalibrating}
            className="flex-1 min-w-[180px] rounded-lg bg-[#0D7A6E] hover:bg-[#0A645A] dark:bg-teal-500 dark:hover:bg-teal-400 text-white dark:text-[#071413] px-4 py-2 text-sm font-medium transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
          >
            {isCalibrating ? 'Calibrating…' : 'Calibrate My Normal Posture'}
          </button>
          <button
            type="button"
            onClick={onResetBaseline}
            title="Reset to default ergonomic baseline"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Baseline
          </button>
        </div>

        {calibrationNotice && (
          <p className="text-xs text-[#0D7A6E] dark:text-teal-400 leading-relaxed">
            {calibrationNotice}
          </p>
        )}

        {/* Baseline vs Current table */}
        <div className="border-t border-slate-100 dark:border-slate-800/90 pt-3">
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400 pb-2">
            <span>Metric</span>
            <div className="flex items-center gap-6 font-mono-tabular">
              <span className="w-14 text-right">Baseline</span>
              <span className="w-14 text-right">Current</span>
            </div>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/70 text-xs">
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-700 dark:text-slate-300">Forward head</span>
              <div className="flex items-center gap-6 font-mono-tabular">
                <span className="w-14 text-right text-slate-500 dark:text-slate-400">
                  {baseline.forwardHeadRatio.toFixed(2)}
                </span>
                <span className="w-14 text-right font-medium text-slate-900 dark:text-slate-100">
                  {isLive ? evaluation.metrics.forwardHeadRatio.toFixed(2) : '—'}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-700 dark:text-slate-300">Rounding ratio</span>
              <div className="flex items-center gap-6 font-mono-tabular">
                <span className="w-14 text-right text-slate-500 dark:text-slate-400">
                  {baseline.shoulderRoundingRatio.toFixed(2)}
                </span>
                <span className="w-14 text-right font-medium text-slate-900 dark:text-slate-100">
                  {isLive ? evaluation.metrics.shoulderRoundingRatio.toFixed(2) : '—'}
                </span>
              </div>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-slate-700 dark:text-slate-300">Lateral tilt</span>
              <div className="flex items-center gap-6 font-mono-tabular">
                <span className="w-14 text-right text-slate-500 dark:text-slate-400">
                  {baseline.lateralLeanDeg.toFixed(1)}°
                </span>
                <span className="w-14 text-right font-medium text-slate-900 dark:text-slate-100">
                  {isLive ? `${evaluation.metrics.lateralLeanDeg.toFixed(1)}°` : '—'}
                </span>
              </div>
            </div>
          </div>
          {calibratedDate && (
            <p className="text-[11px] text-slate-400 dark:text-slate-500 pt-2">
              Saved {calibratedDate} · {baseline.sampleCount} frames
            </p>
          )}
        </div>

        {/* Adaptive learning summary */}
        <div className="border-t border-slate-100 dark:border-slate-800/90 pt-3 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-800 dark:text-slate-200">
              Adaptive sensitivity
            </span>
            <span className="font-mono-tabular text-slate-700 dark:text-slate-300">
              ×{sessionProfile.adaptiveSensitivity.toFixed(2)}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {sensitivityLabel} · {sessionProfile.microShiftCount} micro-shifts absorbed ·{' '}
            {sessionProfile.recentSlouchBouts} sustained bouts this session.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {fatigueInsight}
          </p>
        </div>
      </section>

      {/* Reminder & Threshold Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-slate-400" />
            Reminder Settings
          </h2>
          <button
            type="button"
            onClick={isSnoozed ? onClearSnooze : onSnooze}
            className="text-xs font-medium text-[#0D7A6E] dark:text-teal-400 hover:underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            {isSnoozed ? 'Resume alerts' : 'Snooze (10m)'}
          </button>
        </div>

        <div className="space-y-3.5">
          {/* Warning threshold */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="warning-threshold"
                className="text-slate-700 dark:text-slate-300"
              >
                Warning threshold
              </label>
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {reminderConfig.warningThresholdSec}s
              </span>
            </div>
            <input
              id="warning-threshold"
              type="range"
              min={15}
              max={120}
              step={5}
              value={reminderConfig.warningThresholdSec}
              onChange={(e) => {
                const nextWarn = Number(e.target.value);
                onChangeReminderConfig({
                  ...reminderConfig,
                  warningThresholdSec: nextWarn,
                  alertThresholdSec: Math.max(nextWarn + 15, reminderConfig.alertThresholdSec),
                });
              }}
              className="ergo-slider w-full"
            />
          </div>

          {/* Alert threshold */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="alert-threshold"
                className="text-slate-700 dark:text-slate-300"
              >
                Prolonged alert threshold
              </label>
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {reminderConfig.alertThresholdSec}s
              </span>
            </div>
            <input
              id="alert-threshold"
              type="range"
              min={30}
              max={240}
              step={10}
              value={reminderConfig.alertThresholdSec}
              onChange={(e) => {
                const nextAlert = Number(e.target.value);
                onChangeReminderConfig({
                  ...reminderConfig,
                  alertThresholdSec: nextAlert,
                  warningThresholdSec: Math.min(reminderConfig.warningThresholdSec, nextAlert - 15),
                });
              }}
              className="ergo-slider w-full"
            />
          </div>
        </div>

        {/* Audio chime & browser notification toggles */}
        <div className="border-t border-slate-100 dark:border-slate-800/90 pt-3 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                onChangeReminderConfig({
                  ...reminderConfig,
                  chimeEnabled: !reminderConfig.chimeEnabled,
                })
              }
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {reminderConfig.chimeEnabled ? (
                <Volume2 className="h-4 w-4 text-[#0D7A6E] dark:text-teal-400" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
              <span>Web Audio chime {reminderConfig.chimeEnabled ? 'on' : 'off'}</span>
            </button>
            <button
              type="button"
              onClick={onTestChime}
              className="text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 underline underline-offset-4 cursor-pointer"
            >
              Test chime
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onToggleNotifications}
              disabled={notificationPermission === 'unsupported'}
              className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-50"
            >
              <Bell
                className={`h-4 w-4 ${
                  reminderConfig.browserNotificationsEnabled
                    ? 'text-[#0D7A6E] dark:text-teal-400'
                    : 'text-slate-400'
                }`}
              />
              <span>
                Browser alerts{' '}
                {notificationPermission === 'unsupported'
                  ? '(unsupported)'
                  : notificationPermission === 'denied'
                  ? '(blocked — HUD fallback active)'
                  : reminderConfig.browserNotificationsEnabled
                  ? 'enabled'
                  : 'off'}
              </span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
