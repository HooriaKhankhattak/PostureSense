import type {
  BaselineProfile,
  MonitoringMode,
  PostureEvaluation,
} from '../types';

interface MetricCardsProps {
  mode: MonitoringMode;
  evaluation: PostureEvaluation;
  baseline: BaselineProfile;
  adaptiveSensitivity: number;
}

interface AxisCardData {
  title: string;
  subtitle: string;
  liveText: string;
  baselineText: string;
  deltaText: string;
  severity: number; // 0..1.5+
  statusLabel: string;
}

function getTone(severity: number, isActive: boolean) {
  if (!isActive) {
    return {
      bar: 'bg-slate-300 dark:bg-slate-700',
      text: 'text-slate-500 dark:text-slate-400',
      label: 'Standby',
    };
  }
  if (severity >= 1.0) {
    return {
      bar: 'bg-rose-600 dark:bg-rose-400',
      text: 'text-rose-700 dark:text-rose-300',
      label: 'Above limit',
    };
  }
  if (severity >= 0.62) {
    return {
      bar: 'bg-amber-500 dark:bg-amber-400',
      text: 'text-amber-700 dark:text-amber-300',
      label: 'Drifting',
    };
  }
  return {
    bar: 'bg-[#0D7A6E] dark:bg-teal-400',
    text: 'text-emerald-700 dark:text-emerald-300',
    label: 'Within baseline',
  };
}

function formatSigned(val: number, decimals = 2, suffix = ''): string {
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(decimals)}${suffix}`;
}

export function MetricCards({
  mode,
  evaluation,
  baseline,
  adaptiveSensitivity,
}: MetricCardsProps) {
  const isActive = mode !== 'idle' && evaluation.state !== 'Away / No Person';
  const { metrics, deltas, severity } = evaluation;

  const cards: AxisCardData[] = [
    {
      title: 'Forward Head Tilt',
      subtitle: 'Ear-to-shoulder offset & Z ratio',
      liveText: isActive ? metrics.forwardHeadRatio.toFixed(2) : '—',
      baselineText: baseline.forwardHeadRatio.toFixed(2),
      deltaText: isActive ? formatSigned(deltas.forwardHead, 2) : '—',
      severity: severity.forwardHead,
      statusLabel: getTone(severity.forwardHead, isActive).label,
    },
    {
      title: 'Shoulder Rounding',
      subtitle: metrics.hipsVisible
        ? 'Torso compression & depth spread'
        : 'Upper-body compression estimate',
      liveText: isActive ? metrics.shoulderRoundingRatio.toFixed(2) : '—',
      baselineText: baseline.shoulderRoundingRatio.toFixed(2),
      deltaText: isActive ? formatSigned(deltas.shoulderRounding, 2) : '—',
      severity: severity.shoulderRounding,
      statusLabel: getTone(severity.shoulderRounding, isActive).label,
    },
    {
      title: 'Lateral Lean',
      subtitle: 'Left / right shoulder tilt angle',
      liveText: isActive ? `${metrics.lateralLeanDeg.toFixed(1)}°` : '—',
      baselineText: `${baseline.lateralLeanDeg.toFixed(1)}°`,
      deltaText: isActive ? formatSigned(deltas.lateralLeanDeg, 1, '°') : '—',
      severity: severity.lateralLean,
      statusLabel: getTone(severity.lateralLean, isActive).label,
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {cards.map((card) => {
        const tone = getTone(card.severity, isActive);
        const pct = isActive ? Math.min(100, Math.round(card.severity * 70)) : 0;

        return (
          <div
            key={card.title}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] p-5 flex flex-col gap-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {card.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {card.subtitle}
                </p>
              </div>
              <span className={`text-xs font-medium whitespace-nowrap ${tone.text}`}>
                {card.statusLabel}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2 pt-1">
              <div className="flex items-baseline gap-2">
                <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
                  {card.liveText}
                </span>
                <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                  Δ {card.deltaText}
                </span>
              </div>
              <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
                Base {card.baselineText}
              </span>
            </div>

            {/* Linear tolerance gauge */}
            <div className="space-y-1.5">
              <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${tone.bar}`}
                  style={{ width: `${pct}%` }}
                />
                {/* Warning edge tick marker (~70% maps to 1.0x tolerance) */}
                <span
                  className="absolute top-0 bottom-0 w-px bg-slate-400/70 dark:bg-slate-500/70"
                  style={{ left: '70%' }}
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>Aligned</span>
                <span className="font-mono-tabular">
                  Tolerance ×{adaptiveSensitivity.toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
