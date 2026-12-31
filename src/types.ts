export type PostureState =
  | 'Aligned'
  | 'Mild Drift'
  | 'Forward Head'
  | 'Slouched'
  | 'Leaning'
  | 'Away / No Person';

export type MonitoringMode = 'idle' | 'webcam' | 'demo';

export type DemoPreset =
  | 'auto_cycle'
  | 'aligned'
  | 'forward_head'
  | 'slouched'
  | 'leaning'
  | 'away';

export interface PoseLandmark {
  x: number;
  y: number;
  z: number;
  visibility?: number;
}

export interface PostureMetrics {
  /** Ear-to-shoulder vertical drop normalized by shoulder width (smaller = head closer/forward/lower). */
  neckVerticalRatio: number;
  /** Combined forward-head index (z-depth delta + ear-shoulder horizontal drift + vertical compression). Positive = more forward. */
  forwardHeadRatio: number;
  /** Shoulder-to-hip vertical span normalized by shoulder width (smaller = slouching/rounding). */
  torsoVerticalRatio: number;
  /** Shoulder rounding cue from Z depth + horizontal ear offset + shoulder elevation. */
  shoulderRoundingRatio: number;
  /** Left/right shoulder tilt angle in degrees (positive = leaning right, negative = leaning left). */
  lateralLeanDeg: number;
  /** Normalized horizontal offset of nose relative to shoulder midpoint (in shoulder-width units). */
  headHorizontalOffset: number;
  /** Whether hips were reliably visible in frame. */
  hipsVisible: boolean;
  /** Average visibility confidence across key upper-body landmarks (0..1). */
  confidence: number;
}

export interface PostureEvaluation {
  state: PostureState;
  score: number; // 0..100
  metrics: PostureMetrics;
  deltas: {
    forwardHead: number; // positive = worse (more forward than baseline)
    shoulderRounding: number; // positive = worse (more slouched than baseline)
    lateralLeanDeg: number; // signed delta from baseline angle
    absLateralLeanDeg: number; // absolute deviation from baseline
  };
  severity: {
    forwardHead: number; // 0 = within tolerance, 1 = warning edge, >=1.5 = strong alert
    shoulderRounding: number;
    lateralLean: number;
  };
  primaryIssue: string;
}

export interface BaselineProfile {
  isCalibrated: boolean;
  calibratedAt: string | null;
  sampleCount: number;
  forwardHeadRatio: number;
  shoulderRoundingRatio: number;
  neckVerticalRatio: number;
  torsoVerticalRatio: number;
  lateralLeanDeg: number;
  headHorizontalOffset: number;
  hipsVisibleDuringCalibration: boolean;
  tolerances: {
    forwardHead: number;
    shoulderRounding: number;
    lateralLeanDeg: number;
  };
}

export interface HourlyFatigueBucket {
  hour: number; // 0..23
  avgScore: number;
  samples: number;
  driftEvents: number;
}

export interface SessionProfile {
  totalTrackedSeconds: number;
  goodPostureSeconds: number;
  totalSessions: number;
  driftCounts: {
    mildDrift: number;
    forwardHead: number;
    slouched: number;
    leaning: number;
  };
  recentSlouchBouts: number; // rolling count of sustained unhealthy bouts in current session
  microShiftCount: number; // brief shifts that self-corrected quickly
  adaptiveSensitivity: number; // 0.72..1.28 (lower = tighter nudges, higher = wider tolerance)
  lastUpdatedAt: string;
  hourlyFatigue: HourlyFatigueBucket[];
}

export interface TimelineSample {
  timestamp: number;
  label: string; // HH:MM:SS
  score: number;
  state: PostureState;
  forwardHeadDelta: number;
  slouchDelta: number;
  leanDeltaDeg: number;
}

export interface ReminderConfig {
  warningThresholdSec: number; // default 45
  alertThresholdSec: number; // default 90
  chimeEnabled: boolean;
  browserNotificationsEnabled: boolean;
  volume: number; // 0..1
}

export interface ActiveReminder {
  id: string;
  level: 'warning' | 'alert';
  state: PostureState;
  title: string;
  message: string;
  durationSec: number;
  triggeredAt: number;
}

export interface StretchTimerConfig {
  workMinutes: number; // default 45
  breakMinutes: number; // default 5
}

export interface StretchTimerState {
  phase: 'work' | 'break';
  remainingSec: number;
  isRunning: boolean;
  completedCycles: number;
}

export interface SessionSummaryStats {
  totalTrackedSec: number;
  goodPostureSec: number;
  avgScore: number;
  longestSlouchStreakSec: number;
  currentUnhealthyStreakSec: number;
  driftEventCount: number;
  stateBreakdown: Record<PostureState, number>;
}
