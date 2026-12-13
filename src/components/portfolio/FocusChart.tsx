import { Link } from 'react-router-dom'
import useMeasure from 'react-use-measure'
import type { MetricAnomaly, MetricTrend, ProjectListEntry } from '../../lib/contracts'
import { humanKeyLabel } from '../../lib/format'
import { attentionRank, rankedAnomalies } from '../../lib/insights'
import { formatMetricValue } from '../../lib/metricPresentation'

export interface Focus {
  entry: ProjectListEntry
  trend: MetricTrend
  anomaly: MetricAnomaly | null
}

/**
 * The one chart worth looking at this morning: the most urgent unusual move
 * that has a trend line, else the busiest metric of the project that needs
 * you most. Null when there is nothing to draw.
 */
export function pickFocus(entries: ProjectListEntry[]): Focus | null {
  const live = entries.filter((e) => e.project.status !== 'archived')
  const ranked = [...live].sort((a, b) => attentionRank(a) - attentionRank(b))
  for (const entry of ranked) {
    for (const anomaly of rankedAnomalies(entry)) {
      const trend = entry.trends?.find((t) => t.metricType === anomaly.metricType && t.key === anomaly.key)
      if (trend && trend.spark.filter((v) => v !== null).length >= 2) return { entry, trend, anomaly }
    }
  }
  for (const entry of ranked) {
    const trend = entry.trends?.find((t) => t.spark.filter((v) => v !== null).length >= 2)
    if (trend) return { entry, trend, anomaly: null }
  }
  return null
}

const H = 120
const PAD_B = 6

export default function FocusChart({ focus }: { focus: Focus }) {
  const { entry, trend, anomaly } = focus
  // Draw at the real pixel width so lines and labels keep their size at any width.
  const [ref, { width }] = useMeasure()
  const W = Math.max(width, 1)
  const values = trend.spark
  const nums = values.filter((v): v is number => v !== null)
  const baseline = anomaly?.baseline ?? null
  const lo = Math.min(...nums, baseline ?? Infinity)
  const hi = Math.max(...nums, baseline ?? -Infinity)
  const span = hi - lo || 1
  const x = (i: number) => 4 + (i / Math.max(values.length - 1, 1)) * (W - 8)
  const y = (v: number) => 6 + (1 - (v - lo) / span) * (H - PAD_B - 12)
  const runs: string[][] = [[]]
  values.forEach((v, i) => { if (v === null) runs.push([]); else runs[runs.length - 1].push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`) })
  const lastIdx = values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0).slice(-1)[0]
  const last = values[lastIdx] as number
  const tone = anomaly ? (anomaly.bad ? 'var(--color-bad)' : 'var(--color-good)') : 'var(--color-ink)'
  const metric = entry.keyMetrics.find((m) => m.metricType === trend.metricType && m.key === trend.key)
  const fmt = (v: number) => formatMetricValue(trend.metricType, trend.key, v, metric?.currency, true)
  const label = humanKeyLabel(trend.key)

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-baseline justify-between gap-3">
        <Link to={`/projects/${entry.project.id}`} className="min-w-0 truncate text-sm font-medium hover:underline">{entry.project.name} · {label}</Link>
        <span className="metric-number font-mono text-xl" style={{ color: tone }}>{fmt(last)}</span>
      </div>
      <p className="mt-0.5 text-xs text-ink-muted">
        Daily, last {values.length} days{baseline !== null ? ` · usual about ${fmt(baseline)}` : ''}
      </p>
      <div ref={ref} className="mt-3">
        <svg
          width="100%"
          height={H}
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label={`${entry.project.name} ${label}, last ${values.length} days, latest ${fmt(last)}${baseline !== null ? `, usually about ${fmt(baseline)}` : ''}.`}
          className="block overflow-visible"
        >
          {width > 0 && baseline !== null && (
            <>
              <line x1="0" x2={W} y1={y(baseline)} y2={y(baseline)} stroke="var(--color-line-strong)" strokeDasharray="3 4" />
              <text x="0" y={y(baseline) - 5} fontSize="11" fill="var(--color-ink-muted)">usual</text>
            </>
          )}
          {width > 0 && runs.filter((r) => r.length > 1).map((r, i) => (
            <polyline key={i} points={r.join(' ')} fill="none" stroke="var(--color-ink)" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {width > 0 && <circle cx={x(lastIdx)} cy={y(last)} r="3.5" fill={tone} />}
        </svg>
        <div className="mt-1 flex justify-between text-xs text-ink-muted"><span>{values.length} days ago</span><span>Today</span></div>
      </div>
    </div>
  )
}
