/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { CalibrationAndLearningPanel } from './components/CalibrationAndLearningPanel';
import { LiveMonitorStage } from './components/LiveMonitorStage';
import { MetricCards } from './components/MetricCards';
import { SessionDashboard } from './components/SessionDashboard';
import { StretchBreakCard } from './components/StretchBreakCard';
import { TopStatusBar } from './components/TopStatusBar';
import { usePostureMonitor } from './hooks/usePostureMonitor';

const THEME_STORAGE_KEY = 'posturesense_theme_v1';

function getInitialTheme(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark') return true;
    if (saved === 'light') return false;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => getInitialTheme());

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const monitor = usePostureMonitor(isDark);

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8F9] text-[#0F1A20] dark:bg-[#0B1013] dark:text-[#E8EFF3] transition-colors duration-200">
      <TopStatusBar
        mode={monitor.mode}
        score={monitor.evaluation.score}
        state={monitor.evaluation.state}
        isCalibrated={monitor.baseline.isCalibrated}
        fps={monitor.fps}
        latencyMs={monitor.latencyMs}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
      />

      <main className="mx-auto w-full max-w-[1380px] flex-1 px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Main asymmetric workspace: Live camera & metrics (8) + Calibration & controls (4) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            <LiveMonitorStage
              videoRef={monitor.videoRef}
              canvasRef={monitor.canvasRef}
              mode={monitor.mode}
              modelLoading={monitor.modelLoading}
              cameraError={monitor.cameraError}
              demoPreset={monitor.demoPreset}
              activeDemoLabel={monitor.activeDemoLabel}
              showOverlay={monitor.showOverlay}
              mirrored={monitor.mirrored}
              evaluation={monitor.evaluation}
              isCalibrating={monitor.isCalibrating}
              calibrationSecondsLeft={monitor.calibrationSecondsLeft}
              activeReminder={monitor.activeReminder}
              isSnoozed={monitor.isSnoozed}
              unhealthyStreakSec={monitor.unhealthyStreakSec}
              warningThresholdSec={monitor.reminderConfig.warningThresholdSec}
              onStartWebcam={monitor.startWebcam}
              onStartDemo={monitor.startDemoMode}
              onStop={monitor.stopMonitoring}
              onChangeDemoPreset={monitor.setDemoPreset}
              onToggleOverlay={() => monitor.setShowOverlay((prev) => !prev)}
              onToggleMirrored={() => monitor.setMirrored((prev) => !prev)}
              onCancelCalibration={monitor.cancelCalibration}
              onSnooze={monitor.snoozeReminders}
              onClearSnooze={monitor.clearSnooze}
              onDismissReminder={monitor.dismissReminder}
            />

            <MetricCards
              mode={monitor.mode}
              evaluation={monitor.evaluation}
              baseline={monitor.baseline}
              adaptiveSensitivity={monitor.sessionProfile.adaptiveSensitivity}
            />
          </div>

          <aside className="lg:col-span-4 space-y-4">
            <CalibrationAndLearningPanel
              mode={monitor.mode}
              baseline={monitor.baseline}
              evaluation={monitor.evaluation}
              sessionProfile={monitor.sessionProfile}
              isCalibrating={monitor.isCalibrating}
              calibrationNotice={monitor.calibrationNotice}
              reminderConfig={monitor.reminderConfig}
              notificationPermission={monitor.notificationPermission}
              isSnoozed={monitor.isSnoozed}
              onStartCalibration={monitor.startCalibration}
              onResetBaseline={monitor.resetBaseline}
              onChangeReminderConfig={monitor.setReminderConfig}
              onToggleNotifications={monitor.toggleBrowserNotifications}
              onTestChime={monitor.triggerTestChime}
              onSnooze={monitor.snoozeReminders}
              onClearSnooze={monitor.clearSnooze}
            />

            <StretchBreakCard
              config={monitor.stretchConfig}
              timer={monitor.stretchTimer}
              onToggle={monitor.toggleStretchTimer}
              onReset={monitor.resetStretchTimer}
              onSkip={monitor.skipStretchPhase}
              onUpdateConfig={monitor.updateStretchConfig}
            />
          </aside>
        </div>

        {/* Full-width Session Ergonomics Dashboard & Export */}
        <SessionDashboard
          timeline={monitor.timeline}
          summary={monitor.summary}
          sessionProfile={monitor.sessionProfile}
          isDark={isDark}
          onExportJson={monitor.handleExportJson}
          onExportCsv={monitor.handleExportCsv}
          onClearLog={monitor.clearSessionLog}
        />
      </main>

      <footer className="border-t border-slate-200/80 dark:border-slate-800/80 py-5 px-4 sm:px-6 mt-4">
        <div className="mx-auto max-w-[1380px] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>PostureSense — Local Ergonomics &amp; Posture Monitor</span>
          <span>Powered by in-browser MediaPipe Pose Landmarker</span>
        </div>
      </footer>
    </div>
  );
}
