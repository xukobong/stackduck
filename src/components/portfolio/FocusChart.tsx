import { Link } from 'react-router-dom'
import { useMemo } from 'react'
import TrendChart from '../TrendChart'
import type { MetricAnomaly, MetricTrend, ProjectListEntry } from '../../lib/contracts'
import { humanKeyLabel } from '../../lib/format'
import { attentionRank, rankedAnomalies, usualBand } from '../../lib/insights'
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

const DAY = 86400000

export default function FocusChart({ focus }: { focus: Focus }) {
  const { entry, trend, anomaly } = focus
  const values = trend.spark
  const today = useMemo(() => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime() }, [])
  const data = useMemo(() => values.map((v, i) => ({ t: today - (values.length - 1 - i) * DAY, v })), [values, today])
  // The judged day: the anomaly's date when there is one, else the latest reading.
  const mark = useMemo(() => {
    if (!anomaly?.date) return undefined
    const i = data.findIndex((d) => new Date(d.t).toISOString().slice(0, 10) === anomaly.date)
    return i >= 0 ? i : undefined
  }, [anomaly, data])
  const judged = mark ?? values.length - 1
  const band = useMemo(() => usualBand(values.slice(0, judged), anomaly?.baseline), [values, judged, anomaly])
  const lastIdx = values.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0).slice(-1)[0]
  const shown = (anomaly?.value ?? values[lastIdx]) as number
  const metric = entry.keyMetrics.find((m) => m.metricType === trend.metricType && m.key === trend.key)
  const fmt = (v: number) => formatMetricValue(trend.metricType, trend.key, v, metric?.currency, true)
  const label = humanKeyLabel(trend.key)
  const tone = anomaly ? (anomaly.bad ? 'bad' : 'good') : null
  const day = (t: number) => (t === today ? 'Today' : new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }))

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Link to={`/projects/${entry.project.id}`} className="block truncate text-sm font-semibold tracking-[-0.02em] hover:underline">{entry.project.name} · {label}</Link>
          <p className="mt-0.5 text-xs text-ink-muted">Daily, last {values.length} days</p>
        </div>
        <div className="shrink-0 text-right">
          <span className={`metric-number block font-mono text-2xl leading-none ${tone === 'bad' ? 'text-bad' : tone === 'good' ? 'text-good' : ''}`}>{fmt(shown)}</span>
          {anomaly?.pct != null && (
            <span className={`mt-1.5 inline-block whitespace-nowrap rounded-full px-2 py-0.5 font-mono text-[11px] ${anomaly.bad ? 'bg-bad/10 text-bad' : 'bg-good/10 text-good'}`}>
              {anomaly.pct > 0 ? '▲' : '▼'} {Math.abs(Math.round(anomaly.pct))}% vs usual
            </span>
          )}
        </div>
      </div>
      <div className="mt-3">
        <TrendChart
          data={data}
          band={band ? { lo: Math.max(0, band.lo), hi: band.hi } : null}
          tone={tone}
          mark={mark}
          height={170}
          format={fmt}
          xLabel={day}
          xTicks={3}
          label={`${entry.project.name} ${label}, last ${values.length} days, latest ${fmt(values[lastIdx] as number)}${band ? `, usually ${fmt(Math.max(0, band.lo))} to ${fmt(band.hi)}` : ''}.`}
        />
      </div>
    </div>
  )
}
