import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import type {
  BaselineProfile,
  DemoPreset,
  PoseLandmark,
  PostureEvaluation,
  PostureMetrics,
  PostureState,
} from '../types';

const WASM_CDN =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm';
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// Key MediaPipe BlazePose landmark indices
export const LM = {
  NOSE: 0,
  LEFT_EYE: 2,
  RIGHT_EYE: 5,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
} as const;

let cachedLandmarker: PoseLandmarker | null = null;
let initializingPromise: Promise<PoseLandmarker> | null = null;

/**
 * Loads MediaPipe Pose Landmarker in VIDEO mode with GPU → CPU fallback.
 */
export async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (cachedLandmarker) return cachedLandmarker;
  if (initializingPromise) return initializingPromise;

  initializingPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks(WASM_CDN);
    try {
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      cachedLandmarker = landmarker;
      return landmarker;
    } catch {
      const landmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
      cachedLandmarker = landmarker;
      return landmarker;
    } finally {
      initializingPromise = null;
    }
  })();

  return initializingPromise;
}

export function disposePoseLandmarker(): void {
  if (cachedLandmarker) {
    try {
      cachedLandmarker.close();
    } catch {
      // Ignore close failures
    }
    cachedLandmarker = null;
  }
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function midpoint(a: PoseLandmark, b: PoseLandmark): PoseLandmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

/**
 * Exponential moving average smoother for landmark arrays to avoid jitter.
 */
export function smoothLandmarks(
  prev: PoseLandmark[] | null,
  next: PoseLandmark[],
  alpha = 0.34
): PoseLandmark[] {
  if (!prev || prev.length !== next.length) {
    return next.map((p) => ({ ...p }));
  }
  return next.map((pt, i) => ({
    x: prev[i].x + (pt.x - prev[i].x) * alpha,
    y: prev[i].y + (pt.y - prev[i].y) * alpha,
    z: prev[i].z + (pt.z - prev[i].z) * alpha,
    visibility: pt.visibility,
  }));
}

/**
 * Extracts normalized 2D/3D ergonomic features invariant to camera distance.
 */
export function extractPostureMetrics(
  landmarks: PoseLandmark[]
): PostureMetrics | null {
  if (!landmarks || landmarks.length < 25) return null;

  const nose = landmarks[LM.NOSE];
  const lEar = landmarks[LM.LEFT_EAR];
  const rEar = landmarks[LM.RIGHT_EAR];
  const lShoulder = landmarks[LM.LEFT_SHOULDER];
  const rShoulder = landmarks[LM.RIGHT_SHOULDER];
  const lHip = landmarks[LM.LEFT_HIP];
  const rHip = landmarks[LM.RIGHT_HIP];

  const keyVisibilities = [
    nose.visibility ?? 0.9,
    lEar.visibility ?? 0.9,
    rEar.visibility ?? 0.9,
    lShoulder.visibility ?? 0.9,
    rShoulder.visibility ?? 0.9,
  ];
  const confidence =
    keyVisibilities.reduce((a, b) => a + b, 0) / keyVisibilities.length;

  if (confidence < 0.38) return null;

  const midShoulder = midpoint(lShoulder, rShoulder);
  const midEar = midpoint(lEar, rEar);

  // Inter-shoulder width in normalized coordinates (distance scale anchor)
  const shoulderDx = lShoulder.x - rShoulder.x;
  const shoulderDy = lShoulder.y - rShoulder.y;
  const shoulderWidth = Math.max(0.08, Math.hypot(shoulderDx, shoulderDy));

  // Lateral lean angle: shoulder tilt in degrees (negated for mirror consistency)
  const absDx = Math.max(0.04, Math.abs(lShoulder.x - rShoulder.x));
  const orderedDy =
    lShoulder.x > rShoulder.x
      ? lShoulder.y - rShoulder.y
      : rShoulder.y - lShoulder.y;
  const lateralLeanDeg = (Math.atan2(orderedDy, absDx) * 180) / Math.PI;

  // Ear-to-shoulder vertical drop normalized by shoulder width
  // When user leans head forward or drops chin, ear moves closer to shoulder vertically
  const neckVerticalRatio = (midShoulder.y - midEar.y) / shoulderWidth;

  // Horizontal offset of nose relative to shoulder center (head sideways tilt / drift)
  const headHorizontalOffset = (nose.x - midShoulder.x) / shoulderWidth;

  // 3D Forward Head index combining:
  // - forward Z depth of nose/ears relative to shoulders (negative z = closer to camera)
  // - inverse of neck vertical drop (shorter apparent neck = chin thrust forward/down)
  const earToShoulderZ = (midShoulder.z - midEar.z) * 0.85;
  const noseToShoulderZ = (midShoulder.z - nose.z) * 0.35;
  const neckCompressionCue = clamp(0.62 - neckVerticalRatio, -0.35, 0.55);
  const forwardHeadRatio =
    earToShoulderZ * 0.55 + noseToShoulderZ * 0.25 + neckCompressionCue * 0.9;

  // Hip visibility & vertical torso span
  const hipVis = Math.min(lHip.visibility ?? 0, rHip.visibility ?? 0);
  const hipsVisible = hipVis >= 0.45 && lHip.y < 1.05 && rHip.y < 1.05;
  const midHip = midpoint(lHip, rHip);

  const rawTorsoVertical = hipsVisible
    ? (midHip.y - midShoulder.y) / shoulderWidth
    : 1.32;

  // Shoulder rounding / slouching cue:
  // - torso vertical compression when hips are visible
  // - shoulder Z-forward roll relative to nose/ears
  // - ear-to-shoulder horizontal spread / height drop when cropped
  const torsoCompression = hipsVisible
    ? clamp(1.5 - rawTorsoVertical, -0.4, 0.8)
    : clamp(0.56 - neckVerticalRatio, -0.3, 0.65) * 0.95;

  const shoulderDepthSpread = Math.abs(lShoulder.z - rShoulder.z) * 0.4;
  const shoulderRoundingRatio =
    torsoCompression * 0.72 + shoulderDepthSpread * 0.3 + Math.max(0, forwardHeadRatio) * 0.22;

  return {
    neckVerticalRatio: Number(neckVerticalRatio.toFixed(4)),
    forwardHeadRatio: Number(forwardHeadRatio.toFixed(4)),
    torsoVerticalRatio: Number(rawTorsoVertical.toFixed(4)),
    shoulderRoundingRatio: Number(shoulderRoundingRatio.toFixed(4)),
    lateralLeanDeg: Number(lateralLeanDeg.toFixed(2)),
    headHorizontalOffset: Number(headHorizontalOffset.toFixed(4)),
    hipsVisible,
    confidence: Number(confidence.toFixed(3)),
  };
}

/**
 * Classifies posture and computes 0–100 ergonomic score relative to personal
 * baseline and adaptive sensitivity multiplier.
 */
export function evaluatePosture(
  metrics: PostureMetrics | null,
  baseline: BaselineProfile,
  adaptiveSensitivity = 1.0
): PostureEvaluation {
  if (!metrics) {
    return {
      state: 'Away / No Person',
      score: 0,
      metrics: {
        neckVerticalRatio: 0,
        forwardHeadRatio: 0,
        torsoVerticalRatio: 0,
        shoulderRoundingRatio: 0,
        lateralLeanDeg: 0,
        headHorizontalOffset: 0,
        hipsVisible: false,
        confidence: 0,
      },
      deltas: {
        forwardHead: 0,
        shoulderRounding: 0,
        lateralLeanDeg: 0,
        absLateralLeanDeg: 0,
      },
      severity: {
        forwardHead: 0,
        shoulderRounding: 0,
        lateralLean: 0,
      },
      primaryIssue: 'Step into the camera frame so your head and shoulders are visible.',
    };
  }

  const sens = clamp(adaptiveSensitivity, 0.72, 1.28);

  const fhTol = baseline.tolerances.forwardHead * sens;
  const srTol = baseline.tolerances.shoulderRounding * sens;
  const leanTol = baseline.tolerances.lateralLeanDeg * sens;

  const fhDelta = metrics.forwardHeadRatio - baseline.forwardHeadRatio;
  const srDelta = metrics.shoulderRoundingRatio - baseline.shoulderRoundingRatio;
  const leanDelta = metrics.lateralLeanDeg - baseline.lateralLeanDeg;
  const absLeanDelta = Math.abs(leanDelta);

  // Only penalize unhealthy directions (forward head, rounding/slouching, either side lean)
  const fhExcess = Math.max(0, fhDelta);
  const srExcess = Math.max(0, srDelta);
  const leanExcess = absLeanDelta;

  const sevFH = fhExcess / Math.max(0.05, fhTol);
  const sevSR = srExcess / Math.max(0.05, srTol);
  const sevLean = leanExcess / Math.max(2, leanTol);

  // Smooth score deduction weighted across all three biomechanical axes
  const totalPenalty =
    Math.pow(clamp(sevFH, 0, 2.5), 1.35) * 26 +
    Math.pow(clamp(sevSR, 0, 2.5), 1.35) * 28 +
    Math.pow(clamp(sevLean, 0, 2.5), 1.3) * 22;

  const score = Math.round(clamp(100 - totalPenalty, 12, 100));

  let state: PostureState = 'Aligned';
  let primaryIssue = 'Head, shoulders, and spine match your personal baseline.';

  const maxSev = Math.max(sevFH, sevSR, sevLean);

  if (maxSev >= 1.0) {
    if (sevSR >= sevFH && sevSR >= sevLean) {
      state = 'Slouched';
      primaryIssue = 'Torso compression and shoulder rounding exceed your baseline tolerance.';
    } else if (sevFH >= sevLean) {
      state = 'Forward Head';
      primaryIssue = 'Ears are drifting forward relative to your shoulder line.';
    } else {
      state = 'Leaning';
      primaryIssue =
        leanDelta > 0
          ? 'Right shoulder is dipping lower than your balanced baseline.'
          : 'Left shoulder is dipping lower than your balanced baseline.';
    }
  } else if (maxSev >= 0.62 || score < 82) {
    state = 'Mild Drift';
    if (sevSR >= sevFH && sevSR >= sevLean) {
      primaryIssue = 'Slight upper-back rounding detected — soften your shoulders down.';
    } else if (sevFH >= sevLean) {
      primaryIssue = 'Slight forward head drift — tuck your chin gently back.';
    } else {
      primaryIssue = 'Slight lateral tilt — level both shoulders.';
    }
  }

  return {
    state,
    score,
    metrics,
    deltas: {
      forwardHead: Number(fhDelta.toFixed(3)),
      shoulderRounding: Number(srDelta.toFixed(3)),
      lateralLeanDeg: Number(leanDelta.toFixed(1)),
      absLateralLeanDeg: Number(absLeanDelta.toFixed(1)),
    },
    severity: {
      forwardHead: Number(sevFH.toFixed(2)),
      shoulderRounding: Number(sevSR.toFixed(2)),
      lateralLean: Number(sevLean.toFixed(2)),
    },
    primaryIssue,
  };
}

/**
 * Generates realistic synthetic pose landmarks for Demo / Simulated mode.
 */
export function generateSimulatedPose(
  timeSec: number,
  preset: DemoPreset
): { landmarks: PoseLandmark[] | null; activeDemoLabel: string } {
  let effectivePreset: Exclude<DemoPreset, 'auto_cycle'> =
    preset === 'auto_cycle' ? 'aligned' : preset;

  if (preset === 'auto_cycle') {
    const cycle = timeSec % 46;
    if (cycle < 14) effectivePreset = 'aligned';
    else if (cycle < 24) effectivePreset = 'forward_head';
    else if (cycle < 34) effectivePreset = 'slouched';
    else if (cycle < 41) effectivePreset = 'leaning';
    else effectivePreset = 'aligned';
  }

  if (effectivePreset === 'away') {
    return { landmarks: null, activeDemoLabel: 'Away / No Person' };
  }

  // Natural breathing micro-motion
  const breath = Math.sin(timeSec * 1.4) * 0.005;
  const sway = Math.sin(timeSec * 0.55) * 0.006;

  let headDrop = 0;
  let headForwardZ = 0;
  let torsoCompress = 0;
  let leanShift = 0;
  let shoulderNarrow = 0;
  let label = 'Aligned';

  if (effectivePreset === 'forward_head') {
    const ramp = 0.5 + 0.5 * Math.sin(timeSec * 0.35);
    const k = preset === 'auto_cycle' ? 1 : 0.85 + ramp * 0.15;
    headDrop = 0.055 * k;
    headForwardZ = 0.28 * k;
    label = 'Forward Head';
  } else if (effectivePreset === 'slouched') {
    const k = 1;
    headDrop = 0.048 * k;
    headForwardZ = 0.16 * k;
    torsoCompress = 0.095 * k;
    shoulderNarrow = 0.032 * k;
    label = 'Slouched';
  } else if (effectivePreset === 'leaning') {
    leanShift = 0.048;
    label = 'Leaning';
  }

  // Base 33-point array
  const landmarks: PoseLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.1,
  }));

  const cx = 0.5 + sway;
  const hipY = 0.86;
  const shoulderY = 0.45 + torsoCompress + breath;
  const halfShoulder = 0.16 - shoulderNarrow;
  const headCenterY = shoulderY - 0.175 + headDrop;

  // Shoulders
  landmarks[LM.LEFT_SHOULDER] = {
    x: cx + halfShoulder + leanShift * 0.2,
    y: shoulderY + leanShift,
    z: 0.02 + torsoCompress * 0.4,
    visibility: 0.98,
  };
  landmarks[LM.RIGHT_SHOULDER] = {
    x: cx - halfShoulder + leanShift * 0.2,
    y: shoulderY - leanShift,
    z: 0.02 + torsoCompress * 0.4,
    visibility: 0.98,
  };

  // Elbows
  landmarks[LM.LEFT_ELBOW] = {
    x: cx + halfShoulder + 0.045,
    y: shoulderY + 0.24 + leanShift * 0.7,
    z: -0.02,
    visibility: 0.92,
  };
  landmarks[LM.RIGHT_ELBOW] = {
    x: cx - halfShoulder - 0.045,
    y: shoulderY + 0.24 - leanShift * 0.7,
    z: -0.02,
    visibility: 0.92,
  };

  // Hips
  landmarks[LM.LEFT_HIP] = {
    x: cx + 0.115,
    y: hipY,
    z: 0.04,
    visibility: 0.9,
  };
  landmarks[LM.RIGHT_HIP] = {
    x: cx - 0.115,
    y: hipY,
    z: 0.04,
    visibility: 0.9,
  };

  // Head / Ears / Eyes / Nose
  const headTiltX = leanShift * 0.95;
  landmarks[LM.LEFT_EAR] = {
    x: cx + 0.056 + headTiltX,
    y: headCenterY + 0.015 + leanShift * 0.4,
    z: -0.05 - headForwardZ,
    visibility: 0.96,
  };
  landmarks[LM.RIGHT_EAR] = {
    x: cx - 0.056 + headTiltX,
    y: headCenterY + 0.015 - leanShift * 0.4,
    z: -0.05 - headForwardZ,
    visibility: 0.96,
  };
  landmarks[LM.LEFT_EYE] = {
    x: cx + 0.028 + headTiltX,
    y: headCenterY - 0.008 + leanShift * 0.3,
    z: -0.11 - headForwardZ,
    visibility: 0.97,
  };
  landmarks[LM.RIGHT_EYE] = {
    x: cx - 0.028 + headTiltX,
    y: headCenterY - 0.008 - leanShift * 0.3,
    z: -0.11 - headForwardZ,
    visibility: 0.97,
  };
  landmarks[LM.NOSE] = {
    x: cx + headTiltX,
    y: headCenterY + 0.028,
    z: -0.14 - headForwardZ * 1.15,
    visibility: 0.99,
  };

  return { landmarks, activeDemoLabel: label };
}

function getStateColor(state: PostureState, isDark: boolean): string {
  switch (state) {
    case 'Aligned':
      return isDark ? '#34D399' : '#0D7A6E';
    case 'Mild Drift':
      return isDark ? '#FBBF24' : '#D97706';
    case 'Forward Head':
    case 'Slouched':
    case 'Leaning':
      return isDark ? '#F87171' : '#DC2626';
    default:
      return isDark ? '#94A3B8' : '#64748B';
  }
}

/**
 * Draws a crisp, clinical ergonomic skeleton overlay on the canvas.
 * Handles mirroring cleanly so canvas matches mirrored webcam video.
 */
export function drawPostureOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  landmarks: PoseLandmark[] | null,
  state: PostureState,
  options: {
    mirrored: boolean;
    isDemo: boolean;
    isDark: boolean;
    baseline?: BaselineProfile;
  }
): void {
  ctx.clearRect(0, 0, width, height);

  // If in demo mode, render a subtle ergonomic studio backdrop grid & silhouette guide
  if (options.isDemo) {
    ctx.save();
    ctx.fillStyle = options.isDark ? '#0E1519' : '#EEF2F4';
    ctx.fillRect(0, 0, width, height);

    // Precision grid lines
    ctx.strokeStyle = options.isDark
      ? 'rgba(148, 163, 184, 0.08)'
      : 'rgba(15, 26, 32, 0.06)';
    ctx.lineWidth = 1;
    const step = Math.max(40, Math.round(width / 16));
    for (let x = step; x < width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtle vertical center plumb reference line
  ctx.save();
  ctx.strokeStyle = options.isDark
    ? 'rgba(226, 232, 240, 0.14)'
    : 'rgba(15, 26, 32, 0.12)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 6]);
  ctx.beginPath();
  ctx.moveTo(width / 2, height * 0.08);
  ctx.lineTo(width / 2, height * 0.92);
  ctx.stroke();
  ctx.restore();

  if (!landmarks) return;

  const toCanvas = (lm: PoseLandmark) => ({
    x: (options.mirrored ? 1 - lm.x : lm.x) * width,
    y: lm.y * height,
    vis: lm.visibility ?? 1,
  });

  const nose = toCanvas(landmarks[LM.NOSE]);
  const lEar = toCanvas(landmarks[LM.LEFT_EAR]);
  const rEar = toCanvas(landmarks[LM.RIGHT_EAR]);
  const lShoulder = toCanvas(landmarks[LM.LEFT_SHOULDER]);
  const rShoulder = toCanvas(landmarks[LM.RIGHT_SHOULDER]);
  const lElbow = toCanvas(landmarks[LM.LEFT_ELBOW]);
  const rElbow = toCanvas(landmarks[LM.RIGHT_ELBOW]);
  const lHip = toCanvas(landmarks[LM.LEFT_HIP]);
  const rHip = toCanvas(landmarks[LM.RIGHT_HIP]);

  const midShoulder = {
    x: (lShoulder.x + rShoulder.x) / 2,
    y: (lShoulder.y + rShoulder.y) / 2,
  };
  const midEar = {
    x: (lEar.x + rEar.x) / 2,
    y: (lEar.y + rEar.y) / 2,
  };
  const hipsVisible =
    Math.min(lHip.vis, rHip.vis) >= 0.42 && lHip.y < height * 1.05;
  const midHip = {
    x: (lHip.x + rHip.x) / 2,
    y: (lHip.y + rHip.y) / 2,
  };

  const accent = getStateColor(state, options.isDark);
  const softStroke = options.isDark
    ? 'rgba(241, 245, 249, 0.25)'
    : 'rgba(15, 26, 32, 0.22)';

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // In Demo mode, draw a soft minimal anatomical silhouette behind skeleton
  if (options.isDemo) {
    const shoulderSpan = Math.hypot(
      lShoulder.x - rShoulder.x,
      lShoulder.y - rShoulder.y
    );
    const headRadius = Math.max(26, shoulderSpan * 0.24);
    const headCy = (midEar.y + nose.y) / 2 - headRadius * 0.1;
    const headCx = (midEar.x + nose.x) / 2;

    ctx.fillStyle = options.isDark
      ? 'rgba(45, 212, 191, 0.06)'
      : 'rgba(13, 122, 110, 0.06)';
    ctx.strokeStyle = options.isDark
      ? 'rgba(148, 163, 184, 0.22)'
      : 'rgba(15, 26, 32, 0.14)';
    ctx.lineWidth = 1.5;

    // Torso silhouette
    ctx.beginPath();
    ctx.moveTo(lShoulder.x, lShoulder.y);
    ctx.quadraticCurveTo(
      lShoulder.x + shoulderSpan * 0.12,
      lShoulder.y + shoulderSpan * 0.35,
      lHip.x,
      lHip.y
    );
    ctx.lineTo(rHip.x, rHip.y);
    ctx.quadraticCurveTo(
      rShoulder.x - shoulderSpan * 0.12,
      rShoulder.y + shoulderSpan * 0.35,
      rShoulder.x,
      rShoulder.y
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Head silhouette
    ctx.beginPath();
    ctx.ellipse(headCx, headCy, headRadius * 0.88, headRadius * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Reference horizontal shoulder level guide through midShoulder
  ctx.save();
  ctx.strokeStyle = softStroke;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.moveTo(midShoulder.x - 110, midShoulder.y);
  ctx.lineTo(midShoulder.x + 110, midShoulder.y);
  ctx.stroke();
  ctx.restore();

  // Optional upper arms for framing context
  if (lElbow.vis > 0.45 && rElbow.vis > 0.45) {
    ctx.strokeStyle = softStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(lShoulder.x, lShoulder.y);
    ctx.lineTo(lElbow.x, lElbow.y);
    ctx.moveTo(rShoulder.x, rShoulder.y);
    ctx.lineTo(rElbow.x, rElbow.y);
    ctx.stroke();
  }

  // Spine axis (midHip -> midShoulder -> midEar)
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (hipsVisible) {
    ctx.moveTo(midHip.x, midHip.y);
    ctx.lineTo(midShoulder.x, midShoulder.y);
  } else {
    ctx.moveTo(midShoulder.x, Math.min(height * 0.94, midShoulder.y + 110));
    ctx.lineTo(midShoulder.x, midShoulder.y);
  }
  ctx.lineTo(midEar.x, midEar.y);
  ctx.stroke();

  // Shoulder line
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(lShoulder.x, lShoulder.y);
  ctx.lineTo(rShoulder.x, rShoulder.y);
  ctx.stroke();

  // Ear line
  ctx.strokeStyle = options.isDark
    ? 'rgba(226, 232, 240, 0.55)'
    : 'rgba(15, 26, 32, 0.42)';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(lEar.x, lEar.y);
  ctx.lineTo(rEar.x, rEar.y);
  ctx.stroke();

  // Hip line & torso frame
  if (hipsVisible) {
    ctx.strokeStyle = options.isDark
      ? 'rgba(226, 232, 240, 0.35)'
      : 'rgba(15, 26, 32, 0.25)';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(lHip.x, lHip.y);
    ctx.lineTo(rHip.x, rHip.y);
    ctx.moveTo(lShoulder.x, lShoulder.y);
    ctx.lineTo(lHip.x, lHip.y);
    ctx.moveTo(rShoulder.x, rShoulder.y);
    ctx.lineTo(rHip.x, rHip.y);
    ctx.stroke();
  }

  // Draw crisp landmark joints
  const drawNode = (
    x: number,
    y: number,
    radius: number,
    fill: string,
    ring: string
  ) => {
    ctx.beginPath();
    ctx.arc(x, y, radius + 2.5, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };

  const ringColor = options.isDark
    ? 'rgba(11, 16, 19, 0.85)'
    : 'rgba(255, 255, 255, 0.92)';

  drawNode(lShoulder.x, lShoulder.y, 5.5, accent, ringColor);
  drawNode(rShoulder.x, rShoulder.y, 5.5, accent, ringColor);
  drawNode(midShoulder.x, midShoulder.y, 4, '#FFFFFF', accent);

  drawNode(lEar.x, lEar.y, 4.5, accent, ringColor);
  drawNode(rEar.x, rEar.y, 4.5, accent, ringColor);
  drawNode(nose.x, nose.y, 3.5, options.isDark ? '#E2E8F0' : '#0F1A20', ringColor);

  if (hipsVisible) {
    drawNode(lHip.x, lHip.y, 4.5, accent, ringColor);
    drawNode(rHip.x, rHip.y, 4.5, accent, ringColor);
    drawNode(midHip.x, midHip.y, 3.5, '#FFFFFF', accent);
  }

  // Minimal corner angle readout next to shoulder line
  if (Math.abs(lShoulder.y - rShoulder.y) > 2) {
    const dx = Math.abs(lShoulder.x - rShoulder.x);
    const dy = lShoulder.y - rShoulder.y;
    const deg = Math.round(Math.abs((Math.atan2(dy, Math.max(1, dx)) * 180) / Math.PI));
    if (deg >= 2) {
      ctx.font = '500 11px "IBM Plex Mono", monospace';
      const labelText = `${deg}° tilt`;
      const tw = ctx.measureText(labelText).width;
      const lx = Math.min(width - tw - 16, midShoulder.x + 14);
      const ly = midShoulder.y - 12;
      ctx.fillStyle = options.isDark
        ? 'rgba(11, 16, 19, 0.78)'
        : 'rgba(255, 255, 255, 0.88)';
      ctx.fillRect(lx - 5, ly - 11, tw + 10, 16);
      ctx.fillStyle = accent;
      ctx.fillText(labelText, lx, ly + 1);
    }
  }

  ctx.restore();
}
