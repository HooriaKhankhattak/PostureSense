import { Download, FileSpreadsheet, Trash2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  SessionProfile,
  SessionSummaryStats,
  TimelineSample,
} from '../types';

interface SessionDashboardProps {
  timeline: TimelineSample[];
  summary: SessionSummaryStats;
  sessionProfile: SessionProfile;
  isDark: boolean;
  onExportJson: () => void;
  onExportCsv: () => void;
  onClearLog: () => void;
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  if (mins < 60) return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m`;
}

export function SessionDashboard({
  timeline,
  summary,
  sessionProfile,
  isDark,
  onExportJson,
  onExportCsv,
  onClearLog,
}: SessionDashboardProps) {
  const chartStroke = isDark ? '#2DD4BF' : '#0D7A6E';
  const gridStroke = isDark ? '#223039' : '#E6ECEF';
  const tickColor = isDark ? '#8FA3B0' : '#64748B';

  // Downsample gently if timeline grows beyond 120 points for clean SVG readability
  const chartData =
    timeline.length <= 120
      ? timeline
      : timeline.filter((_, i) => i % Math.ceil(timeline.length / 120) === 0 || i === timeline.length - 1);

  const hourlyData = sessionProfile.hourlyFatigue
    .filter((b) => b.samples > 0)
    .map((b) => ({
      hourLabel: `${b.hour}:00`,
      avgScore: Math.round(b.avgScore),
      driftEvents: b.driftEvents,
    }));

  const goodMinutes = (summary.goodPostureSec / 60).toFixed(1);
  const alignedPct =
    summary.totalTrackedSec > 0
      ? Math.round((summary.goodPostureSec / summary.totalTrackedSec) * 100)
      : 0;

  return (
    <section
      aria-label="Ergonomics session analytics"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A1F] p-5 sm:p-6 space-y-6"
    >
      {/* Header + Export controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 dark:border-slate-800/90 pb-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Session Ergonomics &amp; Posture Log
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Rolling local timeline stored on this device · {timeline.length} samples logged
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onExportJson}
            disabled={timeline.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#19232A] hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            Export JSON
          </button>
          <button
            type="button"
            onClick={onExportCsv}
            disabled={timeline.length === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#19232A] hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onClearLog}
            disabled={timeline.length === 0 && sessionProfile.totalTrackedSeconds === 0}
            aria-label="Clear session log"
            title="Clear session log"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Good posture time</p>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
              {goodMinutes}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              min ({alignedPct}%)
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Longest slouch streak</p>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
              {formatDuration(summary.longestSlouchStreakSec)}
            </span>
            {summary.currentUnhealthyStreakSec > 0 && (
              <span className="font-mono-tabular text-xs text-amber-600 dark:text-amber-400">
                Active {summary.currentUnhealthyStreakSec}s
              </span>
            )}
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Session avg score</p>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
              {summary.totalTrackedSec > 0 ? summary.avgScore : '—'}
            </span>
            <span className="font-mono-tabular text-xs text-slate-400 dark:text-slate-500">
              /100
            </span>
          </div>
        </div>

        <div className="space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">Drift episodes</p>
          <div className="flex items-baseline gap-2">
            <span className="font-mono-tabular text-2xl font-semibold text-slate-900 dark:text-slate-50">
              {summary.driftEventCount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              tracked {formatDuration(summary.totalTrackedSec)}
            </span>
          </div>
        </div>
      </div>

      {/* Main posture quality chart + Time-of-day fatigue chart */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 pt-2">
        <div className="xl:col-span-2 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Posture quality over time
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              Dashed line: drift threshold (80)
            </span>
          </div>

          <div className="h-[220px] w-full rounded-lg border border-slate-100 dark:border-slate-800/80 bg-slate-50/40 dark:bg-[#0F151A] p-2">
            {chartData.length < 2 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500 dark:text-slate-400 px-4 text-center">
                Start your webcam or Demo mode to record live posture quality over time.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="postureScoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={chartStroke} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={chartStroke} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: tickColor }}
                    tickLine={false}
                    axisLine={{ stroke: gridStroke }}
                    minTickGap={34}
                  />
                  <YAxis
                    domain={[0, 100]}
                    ticks={[0, 40, 60, 80, 100]}
                    tick={{ fontSize: 11, fill: tickColor }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <ReferenceLine
                    y={80}
                    stroke={isDark ? '#F59E0B' : '#D97706'}
                    strokeDasharray="4 4"
                    strokeOpacity={0.75}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#131A1F' : '#FFFFFF',
                      borderColor: isDark ? '#2B3A45' : '#CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: isDark ? '#E8EFF3' : '#0F1A20',
                    }}
                    formatter={(value: unknown, _name: unknown, props: { payload?: TimelineSample }) => [
                      `${value}/100 (${props?.payload?.state ?? ''})`,
                      'Score',
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="score"
                    stroke={chartStroke}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#postureScoreFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Time-of-day fatigue pattern */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Time-of-day profile
            </span>
            <span className="text-slate-500 dark:text-slate-400">Hourly avg</span>
          </div>

          <div className="h-[220px] w-full rounded-lg border border-slate-100 dark:border-slate-800/80 bg-slate-50/40 dark:bg-[#0F151A] p-2">
            {hourlyData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-500 dark:text-slate-400 px-4 text-center">
                Hourly posture averages appear as sessions accumulate in local storage.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hourlyData}
                  margin={{ top: 10, right: 8, left: -20, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis
                    dataKey="hourLabel"
                    tick={{ fontSize: 11, fill: tickColor }}
                    tickLine={false}
                    axisLine={{ stroke: gridStroke }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: tickColor }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: isDark ? '#131A1F' : '#FFFFFF',
                      borderColor: isDark ? '#2B3A45' : '#CBD5E1',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: isDark ? '#E8EFF3' : '#0F1A20',
                    }}
                    formatter={(value: unknown) => [`${value}/100`, 'Avg score']}
                  />
                  <Bar
                    dataKey="avgScore"
                    fill={chartStroke}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* State breakdown hairline strip */}
      {summary.totalTrackedSec > 0 && (
        <div className="border-t border-slate-100 dark:border-slate-800/90 pt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
          {(
            ['Aligned', 'Mild Drift', 'Forward Head', 'Slouched', 'Leaning'] as const
          ).map((stateKey) => (
            <div key={stateKey} className="flex items-center gap-1.5 whitespace-nowrap">
              <span>{stateKey}</span>
              <span className="font-mono-tabular font-medium text-slate-900 dark:text-slate-100">
                {formatDuration(summary.stateBreakdown[stateKey] || 0)}
              </span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
