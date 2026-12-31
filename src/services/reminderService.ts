import type { ActiveReminder, PostureState, ReminderConfig } from '../types';

const REMINDER_CONFIG_KEY = 'posturesense_reminder_config_v1';

export const DEFAULT_REMINDER_CONFIG: ReminderConfig = {
  warningThresholdSec: 45,
  alertThresholdSec: 90,
  chimeEnabled: true,
  browserNotificationsEnabled: false,
  volume: 0.45,
};

export interface StretchCue {
  name: string;
  duration: string;
  instruction: string;
}

export const STRETCH_CUES: StretchCue[] = [
  {
    name: 'Chin Tucks',
    duration: '30 sec',
    instruction: 'Gently glide your chin straight back to stack ears over shoulders. Hold 3 seconds, repeat.',
  },
  {
    name: 'Shoulder Rolls',
    duration: '30 sec',
    instruction: 'Lift shoulders slowly toward your ears, then roll back and drop them down to open the chest.',
  },
  {
    name: 'Seated Thoracic Extension',
    duration: '45 sec',
    instruction: 'Clasp hands behind your head, elbows wide, and gently arch your upper back upward.',
  },
  {
    name: '20-20-20 Eye Reset',
    duration: '20 sec',
    instruction: 'Look at an object at least 20 feet away to relax eye strain and neck tension.',
  },
];

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {
      // Autoplay policies may keep context suspended until user gesture
    });
  }
  return sharedAudioCtx;
}

/**
 * Plays a gentle, non-startling harmonic chime using Web Audio synthesis.
 */
export function playGentleChime(
  kind: 'warning' | 'alert' | 'break' | 'calibrated',
  volume = 0.45
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const safeVol = Math.max(0.05, Math.min(1, volume)) * 0.16;
  const now = ctx.currentTime;

  const notes: { freq: number; offset: number; dur: number }[] =
    kind === 'warning'
      ? [
          { freq: 440, offset: 0, dur: 0.45 },
          { freq: 554.37, offset: 0.12, dur: 0.55 },
        ]
      : kind === 'alert'
      ? [
          { freq: 392, offset: 0, dur: 0.4 },
          { freq: 493.88, offset: 0.14, dur: 0.45 },
          { freq: 587.33, offset: 0.28, dur: 0.65 },
        ]
      : kind === 'break'
      ? [
          { freq: 523.25, offset: 0, dur: 0.5 },
          { freq: 659.25, offset: 0.18, dur: 0.6 },
          { freq: 783.99, offset: 0.36, dur: 0.8 },
        ]
      : [
          { freq: 523.25, offset: 0, dur: 0.35 },
          { freq: 659.25, offset: 0.1, dur: 0.55 },
        ];

  for (const note of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(note.freq, now + note.offset);

    gain.gain.setValueAtTime(0.0001, now + note.offset);
    gain.gain.exponentialRampToValueAtTime(safeVol, now + note.offset + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.dur);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + note.offset);
    osc.stop(now + note.offset + note.dur + 0.05);
  }
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isNotificationSupported()) return 'unsupported';
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function sendBrowserNotification(title: string, body: string): boolean {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }
  try {
    new Notification(title, {
      body,
      silent: true,
      tag: 'posturesense-reminder',
    });
    return true;
  } catch {
    return false;
  }
}

export function buildReminderPayload(
  level: 'warning' | 'alert',
  state: PostureState,
  durationSec: number
): ActiveReminder {
  const durationLabel =
    durationSec >= 60
      ? `${Math.floor(durationSec / 60)}m ${durationSec % 60}s`
      : `${durationSec}s`;

  const guidanceMap: Record<PostureState, string> = {
    'Forward Head':
      'Draw your chin softly back and relax your jaw so your ears stack over your shoulders.',
    Slouched:
      'Lengthen through your lower back, let your shoulder blades settle down, and lift your sternum slightly.',
    Leaning:
      'Recenter your weight evenly across both sit bones and level your shoulders.',
    'Mild Drift':
      'Take a slow breath and ease back toward your personal baseline.',
    Aligned: 'Great alignment.',
    'Away / No Person': 'Step back into view when ready.',
  };

  return {
    id: `${level}-${Date.now()}`,
    level,
    state,
    title:
      level === 'warning'
        ? `Gentle check-in: ${state}`
        : `Prolonged strain: ${state}`,
    message: `Held for ${durationLabel}. ${guidanceMap[state]}`,
    durationSec,
    triggeredAt: Date.now(),
  };
}

export function loadReminderConfig(): ReminderConfig {
  try {
    const raw = localStorage.getItem(REMINDER_CONFIG_KEY);
    if (!raw) return { ...DEFAULT_REMINDER_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
    return {
      warningThresholdSec:
        typeof parsed.warningThresholdSec === 'number'
          ? Math.max(10, Math.min(300, parsed.warningThresholdSec))
          : DEFAULT_REMINDER_CONFIG.warningThresholdSec,
      alertThresholdSec:
        typeof parsed.alertThresholdSec === 'number'
          ? Math.max(20, Math.min(600, parsed.alertThresholdSec))
          : DEFAULT_REMINDER_CONFIG.alertThresholdSec,
      chimeEnabled:
        typeof parsed.chimeEnabled === 'boolean'
          ? parsed.chimeEnabled
          : DEFAULT_REMINDER_CONFIG.chimeEnabled,
      browserNotificationsEnabled:
        typeof parsed.browserNotificationsEnabled === 'boolean'
          ? parsed.browserNotificationsEnabled
          : DEFAULT_REMINDER_CONFIG.browserNotificationsEnabled,
      volume:
        typeof parsed.volume === 'number'
          ? Math.max(0.05, Math.min(1, parsed.volume))
          : DEFAULT_REMINDER_CONFIG.volume,
    };
  } catch {
    return { ...DEFAULT_REMINDER_CONFIG };
  }
}

export function saveReminderConfig(config: ReminderConfig): void {
  try {
    localStorage.setItem(REMINDER_CONFIG_KEY, JSON.stringify(config));
  } catch {
    // Ignore
  }
}
