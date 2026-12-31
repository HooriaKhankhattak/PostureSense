import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ActiveReminder,
  BaselineProfile,
  DemoPreset,
  MonitoringMode,
  PoseLandmark,
  PostureEvaluation,
  PostureMetrics,
  ReminderConfig,
  SessionProfile,
  StretchTimerConfig,
  StretchTimerState,
  TimelineSample,
} from '../types';
import {
  clearBaseline,
  clearTimelineAndProfile,
  computeBaselineFromSamples,
  computeSessionSummary,
  exportSessionAsCsv,
  exportSessionAsJson,
  loadBaseline,
  loadSessionProfile,
  loadTimelineSamples,
  recordAdaptiveSample,
  saveBaseline,
  saveSessionProfile,
  saveTimelineSamples,
} from '../services/baselineLearner';
import {
  drawPostureOverlay,
  evaluatePosture,
  extractPostureMetrics,
  generateSimulatedPose,
  getPoseLandmarker,
  smoothLandmarks,
} from '../services/poseEngine';
import {
  buildReminderPayload,
  getNotificationPermission,
  loadReminderConfig,
  playGentleChime,
  requestNotificationPermission,
  saveReminderConfig,
  sendBrowserNotification,
} from '../services/reminderService';

const CALIBRATION_DURATION_SEC = 10;
const MICRO_SHIFT_GRACE_SEC = 3;
const SNOOZE_DURATION_MS = 10 * 60 * 1000;

function formatClockLabel(date: Date): string {
  return date.toLocaleTimeString([], {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function usePostureMonitor(isDark: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const smoothedLandmarksRef = useRef<PoseLandmark[] | null>(null);
  const isDarkRef = useRef<boolean>(isDark);
  const demoStartRef = useRef<number>(performance.now());
  const fpsFramesRef = useRef<number>(0);
  const fpsLastTimeRef = useRef<number>(performance.now());
  const lastLatencyRef = useRef<number>(0);

  // Core monitoring mode & status
  const [mode, setMode] = useState<MonitoringMode>('idle');
  const [modelLoading, setModelLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [demoPreset, setDemoPreset] = useState<DemoPreset>('auto_cycle');
  const [activeDemoLabel, setActiveDemoLabel] = useState<string>('Aligned');
  const [showOverlay, setShowOverlay] = useState<boolean>(true);
  const [mirrored, setMirrored] = useState<boolean>(true);

  // Live telemetry
  const [fps, setFps] = useState<number>(0);
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const [baseline, setBaseline] = useState<BaselineProfile>(() => loadBaseline());
  const [sessionProfile, setSessionProfile] = useState<SessionProfile>(() =>
    loadSessionProfile()
  );
  const [timeline, setTimeline] = useState<TimelineSample[]>(() =>
    loadTimelineSamples()
  );
  const [evaluation, setEvaluation] = useState<PostureEvaluation>(() =>
    evaluatePosture(null, loadBaseline(), 1)
  );

  // Calibration state
  const [isCalibrating, setIsCalibrating] = useState(false);
  const [calibrationSecondsLeft, setCalibrationSecondsLeft] = useState(
    CALIBRATION_DURATION_SEC
  );
  const [calibrationNotice, setCalibrationNotice] = useState<string | null>(null);
  const calibrationSamplesRef = useRef<PostureMetrics[]>([]);
  const calibrationTimerRef = useRef<number | null>(null);

  // Reminder & streak state
  const [reminderConfig, setReminderConfig] = useState<ReminderConfig>(() =>
    loadReminderConfig()
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);
  const [snoozedUntil, setSnoozedUntil] = useState<number | null>(null);
  const [unhealthyStreakSec, setUnhealthyStreakSec] = useState<number>(0);

  // Stretch break interval timer (default 45/5)
  const [stretchConfig, setStretchConfig] = useState<StretchTimerConfig>({
    workMinutes: 45,
    breakMinutes: 5,
  });
  const [stretchTimer, setStretchTimer] = useState<StretchTimerState>({
    phase: 'work',
    remainingSec: 45 * 60,
    isRunning: false,
    completedCycles: 0,
  });

  // Keep refs synced for rAF & 1s interval without restarting loops
  const baselineRef = useRef(baseline);
  const profileRef = useRef(sessionProfile);
  const evaluationRef = useRef(evaluation);
  const demoPresetRef = useRef(demoPreset);
  const showOverlayRef = useRef(showOverlay);
  const mirroredRef = useRef(mirrored);
  const isCalibratingRef = useRef(isCalibrating);
  const reminderConfigRef = useRef(reminderConfig);
  const snoozedUntilRef = useRef(snoozedUntil);

  const unhealthyStreakRef = useRef(0);
  const recoveryGraceRef = useRef(0);
  const warningFiredForStreakRef = useRef(false);
  const alertFiredForStreakRef = useRef(false);
  const lastSampleTimeRef = useRef(0);
  const lastEvalPushRef = useRef(0);
  const saveTickRef = useRef(0);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);
  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);
  useEffect(() => {
    profileRef.current = sessionProfile;
  }, [sessionProfile]);
  useEffect(() => {
    evaluationRef.current = evaluation;
  }, [evaluation]);
  useEffect(() => {
    demoPresetRef.current = demoPreset;
  }, [demoPreset]);
  useEffect(() => {
    showOverlayRef.current = showOverlay;
  }, [showOverlay]);
  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);
  useEffect(() => {
    isCalibratingRef.current = isCalibrating;
  }, [isCalibrating]);
  useEffect(() => {
    reminderConfigRef.current = reminderConfig;
    saveReminderConfig(reminderConfig);
  }, [reminderConfig]);
  useEffect(() => {
    snoozedUntilRef.current = snoozedUntil;
  }, [snoozedUntil]);

  // Helper to stop camera stream and rAF
  const stopCurrentPipeline = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (calibrationTimerRef.current !== null) {
      window.clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
    setIsCalibrating(false);
    setCalibrationSecondsLeft(CALIBRATION_DURATION_SEC);
    smoothedLandmarksRef.current = null;
    lastVideoTimeRef.current = -1;
    setFps(0);
    setLatencyMs(0);

    // Clear canvas
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
  }, []);

  const stopMonitoring = useCallback(() => {
    stopCurrentPipeline();
    setMode('idle');
    setCameraError(null);
    unhealthyStreakRef.current = 0;
    recoveryGraceRef.current = 0;
    warningFiredForStreakRef.current = false;
    alertFiredForStreakRef.current = false;
    setUnhealthyStreakSec(0);
    setEvaluation(evaluatePosture(null, baselineRef.current, profileRef.current.adaptiveSensitivity));
  }, [stopCurrentPipeline]);

  const startWebcam = useCallback(async () => {
    stopCurrentPipeline();
    setCameraError(null);
    setCalibrationNotice(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Webcam access is not supported in this browser. You can switch to Demo mode to test PostureSense.'
      );
      setMode('idle');
      return;
    }

    setModelLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      // Initialize MediaPipe Pose Landmarker in VIDEO mode
      await getPoseLandmarker();
      setModelLoading(false);
      setMode('webcam');
      fpsFramesRef.current = 0;
      fpsLastTimeRef.current = performance.now();
    } catch (err) {
      stopCurrentPipeline();
      setModelLoading(false);
      setMode('idle');

      const domErr = err as { name?: string; message?: string };
      if (domErr?.name === 'NotAllowedError' || domErr?.name === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. Allow webcam access in your browser bar, or launch Demo mode below.'
        );
      } else if (domErr?.name === 'NotFoundError' || domErr?.name === 'DevicesNotFoundError') {
        setCameraError(
          'No camera was detected on this device. Connect a webcam or try Demo mode to explore all features.'
        );
      } else if (domErr?.name === 'NotReadableError') {
        setCameraError(
          'Your camera is currently in use by another application. Close other video apps and try again.'
        );
      } else {
        setCameraError(
          domErr?.message ||
            'Unable to start the webcam or load the pose model. Please try Demo mode or retry.'
        );
      }
    }
  }, [stopCurrentPipeline]);

  const startDemoMode = useCallback(() => {
    stopCurrentPipeline();
    setCameraError(null);
    setCalibrationNotice(null);
    setModelLoading(false);
    demoStartRef.current = performance.now();
    fpsFramesRef.current = 0;
    fpsLastTimeRef.current = performance.now();
    setMode('demo');
  }, [stopCurrentPipeline]);

  // Main real-time inference / demo render loop
  useEffect(() => {
    if (mode === 'idle') return;

    let cancelled = false;

    const tick = async () => {
      if (cancelled) return;

      const canvas = canvasRef.current;
      const video = videoRef.current;
      const now = performance.now();

      let rawLandmarks: PoseLandmark[] | null = null;

      if (mode === 'webcam' && video && video.readyState >= 2) {
        if (video.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = video.currentTime;
          const t0 = performance.now();
          try {
            const landmarker = await getPoseLandmarker();
            const result = landmarker.detectForVideo(video, now);
            lastLatencyRef.current = Math.round(performance.now() - t0);
            if (result.landmarks && result.landmarks.length > 0) {
              rawLandmarks = result.landmarks[0] as PoseLandmark[];
            }
          } catch {
            // Keep loop alive on transient frame hiccup
          }
          fpsFramesRef.current += 1;
        } else {
          rafRef.current = requestAnimationFrame(tick);
          return;
        }
      } else if (mode === 'demo') {
        const t0 = performance.now();
        const elapsedSec = (now - demoStartRef.current) / 1000;
        const sim = generateSimulatedPose(elapsedSec, demoPresetRef.current);
        rawLandmarks = sim.landmarks;
        setActiveDemoLabel((prev) =>
          prev !== sim.activeDemoLabel ? sim.activeDemoLabel : prev
        );
        lastLatencyRef.current = Math.max(1, Math.round(performance.now() - t0) + 3);
        fpsFramesRef.current += 1;
      }

      // Smooth landmarks for jitter-free display & metrics
      if (rawLandmarks) {
        smoothedLandmarksRef.current = smoothLandmarks(
          smoothedLandmarksRef.current,
          rawLandmarks,
          mode === 'demo' ? 0.24 : 0.34
        );
      } else {
        smoothedLandmarksRef.current = null;
      }

      const activeLandmarks = smoothedLandmarksRef.current;
      const metrics = activeLandmarks ? extractPostureMetrics(activeLandmarks) : null;
      const nextEval = evaluatePosture(
        metrics,
        baselineRef.current,
        profileRef.current.adaptiveSensitivity
      );

      // Capture calibration samples cleanly every ~150ms
      if (
        isCalibratingRef.current &&
        metrics &&
        now - lastSampleTimeRef.current > 150
      ) {
        lastSampleTimeRef.current = now;
        calibrationSamplesRef.current.push(metrics);
      }

      // Throttle React state updates (~6–7 Hz) so UI stays responsive & smooth
      if (now - lastEvalPushRef.current > 140) {
        lastEvalPushRef.current = now;
        setEvaluation(nextEval);
      }

      // Draw overlay canvas synced to container / video dimensions
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        const targetW = Math.max(320, Math.round(rect.width));
        const targetH = Math.max(200, Math.round(rect.height));
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        if (
          canvas.width !== Math.round(targetW * dpr) ||
          canvas.height !== Math.round(targetH * dpr)
        ) {
          canvas.width = Math.round(targetW * dpr);
          canvas.height = Math.round(targetH * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          if (showOverlayRef.current || mode === 'demo') {
            drawPostureOverlay(
              ctx,
              targetW,
              targetH,
              showOverlayRef.current ? activeLandmarks : null,
              nextEval.state,
              {
                mirrored: mode === 'webcam' ? mirroredRef.current : false,
                isDemo: mode === 'demo',
                isDark: isDarkRef.current,
                baseline: baselineRef.current,
              }
            );
          } else {
            ctx.clearRect(0, 0, targetW, targetH);
          }
        }
      }

      // FPS readout update every ~750ms
      if (now - fpsLastTimeRef.current >= 750) {
        const elapsed = (now - fpsLastTimeRef.current) / 1000;
        setFps(Math.round(fpsFramesRef.current / Math.max(0.1, elapsed)));
        setLatencyMs(lastLatencyRef.current);
        fpsFramesRef.current = 0;
        fpsLastTimeRef.current = now;
      }

      if (!cancelled) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [mode]);

  // 1-second session logger, prolonged strain detector, and adaptive learner
  useEffect(() => {
    if (mode === 'idle') return;

    const interval = window.setInterval(() => {
      const ev = evaluationRef.current;
      const cfg = reminderConfigRef.current;
      const isSnoozed =
        snoozedUntilRef.current !== null && Date.now() < snoozedUntilRef.current;

      const isUnhealthy =
        ev.state === 'Forward Head' ||
        ev.state === 'Slouched' ||
        ev.state === 'Leaning';

      let sustainedBoutTriggered = false;
      let microShiftResolved = false;

      if (isCalibratingRef.current || ev.state === 'Away / No Person') {
        unhealthyStreakRef.current = 0;
        recoveryGraceRef.current = 0;
        warningFiredForStreakRef.current = false;
        alertFiredForStreakRef.current = false;
      } else if (isUnhealthy) {
        recoveryGraceRef.current = 0;
        unhealthyStreakRef.current += 1;
        const streak = unhealthyStreakRef.current;

        if (!isSnoozed) {
          if (streak >= cfg.alertThresholdSec && !alertFiredForStreakRef.current) {
            alertFiredForStreakRef.current = true;
            sustainedBoutTriggered = true;
            const reminder = buildReminderPayload('alert', ev.state, streak);
            setActiveReminder(reminder);
            if (cfg.chimeEnabled) playGentleChime('alert', cfg.volume);
            if (cfg.browserNotificationsEnabled) {
              sendBrowserNotification(reminder.title, reminder.message);
            }
          } else if (
            streak >= cfg.warningThresholdSec &&
            !warningFiredForStreakRef.current
          ) {
            warningFiredForStreakRef.current = true;
            sustainedBoutTriggered = true;
            const reminder = buildReminderPayload('warning', ev.state, streak);
            setActiveReminder(reminder);
            if (cfg.chimeEnabled) playGentleChime('warning', cfg.volume);
            if (cfg.browserNotificationsEnabled) {
              sendBrowserNotification(reminder.title, reminder.message);
            }
          }
        }
      } else {
        // Brief grace buffer (3s) so quick glances don't reset or falsely trigger
        if (unhealthyStreakRef.current > 0) {
          recoveryGraceRef.current += 1;
          if (recoveryGraceRef.current >= MICRO_SHIFT_GRACE_SEC) {
            if (
              unhealthyStreakRef.current >= 4 &&
              unhealthyStreakRef.current < cfg.warningThresholdSec
            ) {
              microShiftResolved = true;
            }
            unhealthyStreakRef.current = 0;
            recoveryGraceRef.current = 0;
            warningFiredForStreakRef.current = false;
            alertFiredForStreakRef.current = false;
            // Gently clear active reminder once user restores alignment
            setActiveReminder((prev) =>
              prev && ev.state === 'Aligned' ? null : prev
            );
          }
        }
      }

      setUnhealthyStreakSec(unhealthyStreakRef.current);

      // Update adaptive profile
      if (!isCalibratingRef.current) {
        setSessionProfile((prev) => {
          const next = recordAdaptiveSample(prev, ev.state, ev.score, {
            sustainedBoutTriggered,
            microShiftResolved,
          });
          profileRef.current = next;
          return next;
        });

        // Append timeline sample (keep last 300 seconds = 5 minutes high-res rolling window)
        const now = new Date();
        const sample: TimelineSample = {
          timestamp: now.getTime(),
          label: formatClockLabel(now),
          score: ev.score,
          state: ev.state,
          forwardHeadDelta: ev.deltas.forwardHead,
          slouchDelta: ev.deltas.shoulderRounding,
          leanDeltaDeg: ev.deltas.lateralLeanDeg,
        };

        setTimeline((prev) => {
          const next = [...prev.slice(-299), sample];
          saveTickRef.current += 1;
          if (saveTickRef.current % 5 === 0) {
            saveSessionProfile(profileRef.current);
            saveTimelineSamples(next);
          }
          return next;
        });
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [mode]);

  // Stretch break interval timer loop
  useEffect(() => {
    if (!stretchTimer.isRunning) return;
    const id = window.setInterval(() => {
      setStretchTimer((prev) => {
        if (!prev.isRunning) return prev;
        if (prev.remainingSec > 1) {
          return { ...prev, remainingSec: prev.remainingSec - 1 };
        }
        // Phase complete
        if (reminderConfigRef.current.chimeEnabled) {
          playGentleChime('break', reminderConfigRef.current.volume);
        }
        const nextPhase = prev.phase === 'work' ? 'break' : 'work';
        if (reminderConfigRef.current.browserNotificationsEnabled) {
          sendBrowserNotification(
            nextPhase === 'break'
              ? 'Time for a stretch break'
              : 'Stretch break complete',
            nextPhase === 'break'
              ? `Stand, roll your shoulders, and rest your eyes for ${stretchConfig.breakMinutes} minutes.`
              : `Ready for your next ${stretchConfig.workMinutes}-minute ergonomic focus block.`
          );
        }
        return {
          phase: nextPhase,
          remainingSec:
            nextPhase === 'break'
              ? stretchConfig.breakMinutes * 60
              : stretchConfig.workMinutes * 60,
          isRunning: true,
          completedCycles:
            prev.phase === 'break' ? prev.completedCycles + 1 : prev.completedCycles,
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [stretchTimer.isRunning, stretchConfig.workMinutes, stretchConfig.breakMinutes]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCurrentPipeline();
    };
  }, [stopCurrentPipeline]);

  // Calibration controls
  const startCalibration = useCallback(() => {
    if (mode === 'idle') {
      setCalibrationNotice('Start your webcam or Demo mode first to calibrate.');
      return;
    }
    if (calibrationTimerRef.current !== null) {
      window.clearInterval(calibrationTimerRef.current);
    }

    calibrationSamplesRef.current = [];
    setCalibrationNotice(null);
    setCalibrationSecondsLeft(CALIBRATION_DURATION_SEC);
    setIsCalibrating(true);
    isCalibratingRef.current = true;

    let remaining = CALIBRATION_DURATION_SEC;
    calibrationTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining > 0) {
        setCalibrationSecondsLeft(remaining);
      } else {
        if (calibrationTimerRef.current !== null) {
          window.clearInterval(calibrationTimerRef.current);
          calibrationTimerRef.current = null;
        }
        setIsCalibrating(false);
        isCalibratingRef.current = false;
        setCalibrationSecondsLeft(CALIBRATION_DURATION_SEC);

        const captured = calibrationSamplesRef.current;
        if (captured.length < 5) {
          setCalibrationNotice(
            'Not enough clear pose samples were captured. Ensure your head and shoulders stay visible during calibration.'
          );
          return;
        }
        const newBaseline = computeBaselineFromSamples(captured);
        setBaseline(newBaseline);
        saveBaseline(newBaseline);
        setCalibrationNotice(
          `Personal baseline saved from ${captured.length} frames.`
        );
        if (reminderConfigRef.current.chimeEnabled) {
          playGentleChime('calibrated', reminderConfigRef.current.volume);
        }
      }
    }, 1000);
  }, [mode]);

  const cancelCalibration = useCallback(() => {
    if (calibrationTimerRef.current !== null) {
      window.clearInterval(calibrationTimerRef.current);
      calibrationTimerRef.current = null;
    }
    setIsCalibrating(false);
    isCalibratingRef.current = false;
    setCalibrationSecondsLeft(CALIBRATION_DURATION_SEC);
    calibrationSamplesRef.current = [];
  }, []);

  const resetBaseline = useCallback(() => {
    const fallback = clearBaseline();
    setBaseline(fallback);
    setCalibrationNotice('Reset to default ergonomic baseline.');
  }, []);

  const snoozeReminders = useCallback(() => {
    setSnoozedUntil(Date.now() + SNOOZE_DURATION_MS);
    setActiveReminder(null);
  }, []);

  const clearSnooze = useCallback(() => {
    setSnoozedUntil(null);
  }, []);

  const dismissReminder = useCallback(() => {
    setActiveReminder(null);
  }, []);

  const triggerTestChime = useCallback(() => {
    playGentleChime('warning', reminderConfigRef.current.volume);
  }, []);

  const toggleBrowserNotifications = useCallback(async () => {
    if (!reminderConfigRef.current.browserNotificationsEnabled) {
      const perm = await requestNotificationPermission();
      setNotificationPermission(perm);
      setReminderConfig((prev) => ({
        ...prev,
        browserNotificationsEnabled: perm === 'granted',
      }));
    } else {
      setReminderConfig((prev) => ({
        ...prev,
        browserNotificationsEnabled: false,
      }));
    }
  }, []);

  const toggleStretchTimer = useCallback(() => {
    setStretchTimer((prev) => ({ ...prev, isRunning: !prev.isRunning }));
  }, []);

  const resetStretchTimer = useCallback(() => {
    setStretchTimer((prev) => ({
      ...prev,
      phase: 'work',
      remainingSec: stretchConfig.workMinutes * 60,
      isRunning: false,
    }));
  }, [stretchConfig.workMinutes]);

  const skipStretchPhase = useCallback(() => {
    setStretchTimer((prev) => {
      const nextPhase = prev.phase === 'work' ? 'break' : 'work';
      return {
        ...prev,
        phase: nextPhase,
        remainingSec:
          nextPhase === 'break'
            ? stretchConfig.breakMinutes * 60
            : stretchConfig.workMinutes * 60,
      };
    });
  }, [stretchConfig.workMinutes, stretchConfig.breakMinutes]);

  const updateStretchConfig = useCallback((next: StretchTimerConfig) => {
    setStretchConfig(next);
    setStretchTimer((prev) =>
      prev.isRunning
        ? prev
        : {
            ...prev,
            remainingSec:
              prev.phase === 'work' ? next.workMinutes * 60 : next.breakMinutes * 60,
          }
    );
  }, []);

  const clearSessionLog = useCallback(() => {
    const fresh = clearTimelineAndProfile();
    setTimeline([]);
    setSessionProfile(fresh);
    profileRef.current = fresh;
    unhealthyStreakRef.current = 0;
    setUnhealthyStreakSec(0);
  }, []);

  const summary = useMemo(
    () => computeSessionSummary(timeline, unhealthyStreakSec),
    [timeline, unhealthyStreakSec]
  );

  const handleExportJson = useCallback(() => {
    exportSessionAsJson(baseline, sessionProfile, summary, timeline);
  }, [baseline, sessionProfile, summary, timeline]);

  const handleExportCsv = useCallback(() => {
    exportSessionAsCsv(timeline);
  }, [timeline]);

  const isSnoozed = snoozedUntil !== null && Date.now() < snoozedUntil;

  return {
    videoRef,
    canvasRef,
    mode,
    modelLoading,
    cameraError,
    demoPreset,
    setDemoPreset,
    activeDemoLabel,
    showOverlay,
    setShowOverlay,
    mirrored,
    setMirrored,
    fps,
    latencyMs,
    baseline,
    sessionProfile,
    timeline,
    evaluation,
    summary,
    isCalibrating,
    calibrationSecondsLeft,
    calibrationNotice,
    reminderConfig,
    setReminderConfig,
    notificationPermission,
    activeReminder,
    snoozedUntil,
    isSnoozed,
    unhealthyStreakSec,
    stretchConfig,
    stretchTimer,
    startWebcam,
    startDemoMode,
    stopMonitoring,
    startCalibration,
    cancelCalibration,
    resetBaseline,
    snoozeReminders,
    clearSnooze,
    dismissReminder,
    triggerTestChime,
    toggleBrowserNotifications,
    toggleStretchTimer,
    resetStretchTimer,
    skipStretchPhase,
    updateStretchConfig,
    clearSessionLog,
    handleExportJson,
    handleExportCsv,
  };
}
