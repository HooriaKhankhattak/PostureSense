import type {
  BaselineProfile,
  PostureMetrics,
  PostureState,
  SessionProfile,
  SessionSummaryStats,
  TimelineSample,
} from '../types';

const BASELINE_STORAGE_KEY = 'posturesense_baseline_v1';
const PROFILE_STORAGE_KEY = 'posturesense_profile_v1';
const TIMELINE_STORAGE_KEY = 'posturesense_timeline_v1';

export const DEFAULT_BASELINE: BaselineProfile = {
  isCalibrated: false,
  calibratedAt: null,
  sampleCount: 0,
  forwardHeadRatio: 0.22,
  shoulderRoundingRatio: 0.34,
  neckVerticalRatio: 0.44,
  torsoVerticalRatio: 1.32,
  lateralLeanDeg: 0,
  headHorizontalOffset: 0,
  hipsVisibleDuringCalibration: false,
  tolerances: {
    forwardHead: 0.14,
    shoulderRounding: 0.15,
    lateralLeanDeg: 6.5,
  },
};

export function createDefaultSessionProfile(): SessionProfile {
  return {
    totalTrackedSeconds: 0,
    goodPostureSeconds: 0,
    totalSessions: 1,
    driftCounts: {
      mildDrift: 0,
      forwardHead: 0,
      slouched: 0,
      leaning: 0,
    },
    recentSlouchBouts: 0,
    microShiftCount: 0,
    adaptiveSensitivity: 1.0,
    lastUpdatedAt: new Date().toISOString(),
    hourlyFatigue: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      avgScore: 0,
      samples: 0,
      driftEvents: 0,
    })),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function trimmedMean(values: number[], trimFraction = 0.1): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const cut = Math.floor(sorted.length * trimFraction);
  const sliced = sorted.slice(cut, sorted.length - cut);
  const target = sliced.length > 0 ? sliced : sorted;
  return target.reduce((sum, v) => sum + v, 0) / target.length;
}

function stdDev(values: number[], mean: number): number {
  if (values.length < 2) return 0;
  const variance =
    values.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / (values.length - 1);
  return Math.sqrt(variance);
}

/**
 * Computes a personalized ergonomic baseline from samples captured during
 * the 10-second calibration countdown using outlier-trimmed statistics.
 */
export function computeBaselineFromSamples(samples: PostureMetrics[]): BaselineProfile {
  if (samples.length < 5) {
    return { ...DEFAULT_BASELINE };
  }

  const forwardHeads = samples.map((s) => s.forwardHeadRatio);
  const roundings = samples.map((s) => s.shoulderRoundingRatio);
  const neckVerts = samples.map((s) => s.neckVerticalRatio);
  const torsoVerts = samples.map((s) => s.torsoVerticalRatio);
  const leans = samples.map((s) => s.lateralLeanDeg);
  const headOffsets = samples.map((s) => s.headHorizontalOffset);

  const forwardHeadMean = trimmedMean(forwardHeads);
  const roundingMean = trimmedMean(roundings);
  const neckVertMean = trimmedMean(neckVerts);
  const torsoVertMean = trimmedMean(torsoVerts);
  const leanMean = trimmedMean(leans);
  const headOffsetMean = trimmedMean(headOffsets);

  const fhStd = stdDev(forwardHeads, forwardHeadMean);
  const srStd = stdDev(roundings, roundingMean);
  const leanStd = stdDev(leans, leanMean);

  const hipsVisibleRatio =
    samples.filter((s) => s.hipsVisible).length / Math.max(1, samples.length);

  return {
    isCalibrated: true,
    calibratedAt: new Date().toISOString(),
    sampleCount: samples.length,
    forwardHeadRatio: Number(forwardHeadMean.toFixed(4)),
    shoulderRoundingRatio: Number(roundingMean.toFixed(4)),
    neckVerticalRatio: Number(neckVertMean.toFixed(4)),
    torsoVerticalRatio: Number(torsoVertMean.toFixed(4)),
    lateralLeanDeg: Number(leanMean.toFixed(2)),
    headHorizontalOffset: Number(headOffsetMean.toFixed(4)),
    hipsVisibleDuringCalibration: hipsVisibleRatio >= 0.4,
    tolerances: {
      // Allow natural breathing/micro-movement while bounding extremes
      forwardHead: Number(clamp(0.11 + fhStd * 1.4, 0.1, 0.22).toFixed(3)),
      shoulderRounding: Number(clamp(0.12 + srStd * 1.4, 0.1, 0.24).toFixed(3)),
      lateralLeanDeg: Number(clamp(5.2 + leanStd * 1.5, 4.5, 9.5).toFixed(1)),
    },
  };
}

/**
 * Updates rolling session profile and adapts reminder sensitivity:
 * - Brief micro-shifts that self-correct widen tolerance slightly (up to 1.28×)
 * - Repeated sustained slouching bouts tighten nudges smoothly (down to 0.72×)
 */
export function recordAdaptiveSample(
  profile: SessionProfile,
  state: PostureState,
  score: number,
  options?: {
    sustainedBoutTriggered?: boolean;
    microShiftResolved?: boolean;
  }
): SessionProfile {
  if (state === 'Away / No Person') {
    return profile;
  }

  const now = new Date();
  const hour = now.getHours();

  const hourlyFatigue = profile.hourlyFatigue.map((bucket) => {
    if (bucket.hour !== hour) return bucket;
    const nextSamples = bucket.samples + 1;
    const nextAvg =
      bucket.samples === 0
        ? score
        : (bucket.avgScore * bucket.samples + score) / nextSamples;
    const isDrift =
      state === 'Forward Head' || state === 'Slouched' || state === 'Leaning';
    return {
      ...bucket,
      samples: nextSamples,
      avgScore: Number(nextAvg.toFixed(1)),
      driftEvents: bucket.driftEvents + (isDrift ? 1 : 0),
    };
  });

  const driftCounts = { ...profile.driftCounts };
  if (state === 'Mild Drift') driftCounts.mildDrift += 1;
  if (state === 'Forward Head') driftCounts.forwardHead += 1;
  if (state === 'Slouched') driftCounts.slouched += 1;
  if (state === 'Leaning') driftCounts.leaning += 1;

  let adaptiveSensitivity = profile.adaptiveSensitivity;
  let recentSlouchBouts = profile.recentSlouchBouts;
  let microShiftCount = profile.microShiftCount;

  if (options?.sustainedBoutTriggered) {
    recentSlouchBouts += 1;
    adaptiveSensitivity = clamp(adaptiveSensitivity - 0.06, 0.72, 1.28);
  } else if (options?.microShiftResolved) {
    microShiftCount += 1;
    // Slightly widen tolerance for natural micro-shifts if not repeatedly slouching
    adaptiveSensitivity = clamp(adaptiveSensitivity + 0.025, 0.72, 1.28);
  } else if (state === 'Aligned') {
    // Gentle drift back toward neutral 1.0 when sitting well
    if (adaptiveSensitivity < 1.0) {
      adaptiveSensitivity = Math.min(1.0, adaptiveSensitivity + 0.002);
    }
  }

  return {
    ...profile,
    totalTrackedSeconds: profile.totalTrackedSeconds + 1,
    goodPostureSeconds:
      profile.goodPostureSeconds + (state === 'Aligned' ? 1 : 0),
    driftCounts,
    recentSlouchBouts,
    microShiftCount,
    adaptiveSensitivity: Number(adaptiveSensitivity.toFixed(3)),
    lastUpdatedAt: now.toISOString(),
    hourlyFatigue,
  };
}

export function getFatigueInsight(profile: SessionProfile): string {
  const populated = profile.hourlyFatigue.filter((b) => b.samples >= 10);
  if (populated.length < 2) {
    return 'Keep monitoring to surface personal time-of-day fatigue patterns.';
  }
  const worst = [...populated].sort((a, b) => a.avgScore - b.avgScore)[0];
  const best = [...populated].sort((a, b) => b.avgScore - a.avgScore)[0];
  if (best.hour === worst.hour || Math.abs(best.avgScore - worst.avgScore) < 4) {
    return 'Your posture remains steady across your tracked hours.';
  }
  const formatHour = (h: number) => {
    const suffix = h >= 12 ? 'PM' : 'AM';
    const hour12 = h % 12 === 0 ? 12 : h % 12;
    return `${hour12}:00 ${suffix}`;
  };
  return `Peak focus near ${formatHour(best.hour)} (${Math.round(best.avgScore)} avg); mild fatigue appears around ${formatHour(worst.hour)} (${Math.round(worst.avgScore)} avg).`;
}

export function loadBaseline(): BaselineProfile {
  try {
    const raw = localStorage.getItem(BASELINE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BASELINE };
    const parsed = JSON.parse(raw) as BaselineProfile;
    if (typeof parsed.forwardHeadRatio !== 'number' || !parsed.tolerances) {
      return { ...DEFAULT_BASELINE };
    }
    return parsed;
  } catch {
    return { ...DEFAULT_BASELINE };
  }
}

export function saveBaseline(baseline: BaselineProfile): void {
  try {
    localStorage.setItem(BASELINE_STORAGE_KEY, JSON.stringify(baseline));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearBaseline(): BaselineProfile {
  try {
    localStorage.removeItem(BASELINE_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return { ...DEFAULT_BASELINE };
}

export function loadSessionProfile(): SessionProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultSessionProfile();
    const parsed = JSON.parse(raw) as SessionProfile;
    if (!Array.isArray(parsed.hourlyFatigue) || parsed.hourlyFatigue.length !== 24) {
      return createDefaultSessionProfile();
    }
    return {
      ...parsed,
      totalSessions: (parsed.totalSessions || 0) + 1,
      recentSlouchBouts: 0,
    };
  } catch {
    return createDefaultSessionProfile();
  }
}

export function saveSessionProfile(profile: SessionProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore
  }
}

export function loadTimelineSamples(): TimelineSample[] {
  try {
    const raw = localStorage.getItem(TIMELINE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TimelineSample[];
    return Array.isArray(parsed) ? parsed.slice(-300) : [];
  } catch {
    return [];
  }
}

export function saveTimelineSamples(samples: TimelineSample[]): void {
  try {
    localStorage.setItem(TIMELINE_STORAGE_KEY, JSON.stringify(samples.slice(-300)));
  } catch {
    // Ignore
  }
}

export function clearTimelineAndProfile(): SessionProfile {
  try {
    localStorage.removeItem(TIMELINE_STORAGE_KEY);
    localStorage.removeItem(PROFILE_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return createDefaultSessionProfile();
}

export function computeSessionSummary(
  timeline: TimelineSample[],
  currentUnhealthyStreakSec: number
): SessionSummaryStats {
  const breakdown: Record<PostureState, number> = {
    Aligned: 0,
    'Mild Drift': 0,
    'Forward Head': 0,
    Slouched: 0,
    Leaning: 0,
    'Away / No Person': 0,
  };

  let tracked = 0;
  let scoreSum = 0;
  let longestStreak = 0;
  let runningStreak = 0;
  let driftEvents = 0;
  let prevUnhealthy = false;

  for (const sample of timeline) {
    breakdown[sample.state] = (breakdown[sample.state] || 0) + 1;
    if (sample.state === 'Away / No Person') {
      runningStreak = 0;
      prevUnhealthy = false;
      continue;
    }

    tracked += 1;
    scoreSum += sample.score;

    const isUnhealthy =
      sample.state === 'Forward Head' ||
      sample.state === 'Slouched' ||
      sample.state === 'Leaning';

    if (isUnhealthy) {
      runningStreak += 1;
      if (runningStreak > longestStreak) longestStreak = runningStreak;
      if (!prevUnhealthy) driftEvents += 1;
    } else {
      runningStreak = 0;
    }
    prevUnhealthy = isUnhealthy;
  }

  return {
    totalTrackedSec: tracked,
    goodPostureSec: breakdown.Aligned,
    avgScore: tracked > 0 ? Math.round(scoreSum / tracked) : 0,
    longestSlouchStreakSec: Math.max(longestStreak, currentUnhealthyStreakSec),
    currentUnhealthyStreakSec,
    driftEventCount: driftEvents,
    stateBreakdown: breakdown,
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportSessionAsJson(
  baseline: BaselineProfile,
  profile: SessionProfile,
  summary: SessionSummaryStats,
  timeline: TimelineSample[]
): void {
  const payload = {
    app: 'PostureSense',
    exportedAt: new Date().toISOString(),
    baseline,
    summary,
    adaptiveProfile: {
      adaptiveSensitivity: profile.adaptiveSensitivity,
      recentSlouchBouts: profile.recentSlouchBouts,
      microShiftCount: profile.microShiftCount,
      totalTrackedSeconds: profile.totalTrackedSeconds,
      goodPostureSeconds: profile.goodPostureSeconds,
      driftCounts: profile.driftCounts,
    },
    timeline,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  triggerDownload(blob, `posturesense-session-${dateStamp()}.json`);
}

export function exportSessionAsCsv(timeline: TimelineSample[]): void {
  const headers = [
    'timestamp_iso',
    'local_time',
    'score',
    'state',
    'forward_head_delta',
    'slouch_delta',
    'lateral_lean_delta_deg',
  ];

  const rows = timeline.map((s) =>
    [
      new Date(s.timestamp).toISOString(),
      s.label,
      s.score,
      s.state,
      s.forwardHeadDelta,
      s.slouchDelta,
      s.leanDeltaDeg,
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `posturesense-session-${dateStamp()}.csv`);
}

function dateStamp(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
