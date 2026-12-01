import { useEffect, useState } from 'react'
import { ArrowRight, Sparkles, TriangleAlert } from 'lucide-react'
import { CartesianGrid, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'
import { useReducedMotion } from 'motion/react'
import { api, ApiError } from '../lib/api'
import { Link } from 'react-router-dom'
import { humanKeyLabel, metricFamilyLabel } from '../lib/format'
import { formatMetricValue, freshness, isMoneyMetric, metricUnit } from '../lib/metricPresentation'
import type { MetricAnomaly, ProjectListEntry } from '../lib/contracts'
import { anomalyText, rankedAnomalies } from '../lib/insights'
import type { ConnectorInstance, MetricType } from '../types'

export interface MetricKey { metricType: MetricType; key: string; value?: number; at?: string; currency?: string | null }
interface Point { time: string; value: number; currency?: string | null }
interface Bucket { date: string; points: Point[]; dailyAggregate?: { sum: number; last?: number } }
type Series = { status: 'loading' } | { status: 'error' } | { status: 'locked'; message: string } | { status: 'ready'; points: Point[]; daily: boolean }

function MetricChart({ projectId, metric, hours, now, anomaly, wide }: { projectId: string; metric: MetricKey; hours: number; now: number; anomaly?: MetricAnomaly; wide?: boolean }) {
  const [series, setSeries] = useState<Series>({ status: 'loading' })
  const [retry, setRetry] = useState(0)
  const reducedMotion = useReducedMotion()
  useEffect(() => {
    let cancelled = false
    setSeries({ status: 'loading' })
    const from = new Date(now - hours * 3600000).toISOString().slice(0, 10)
    const to = new Date(now).toISOString().slice(0, 10)
    api<{ buckets: Bucket[]; aggregation?: 'sum' | 'last' }>(`/v1/projects/${projectId}/metrics?metricType=${metric.metricType}&key=${encodeURIComponent(metric.key)}&from=${from}&to=${to}`)
      .then(response => {
        // Counters over multi-day ranges read best as one total per day;
        // individual increments make a meaningless sawtooth.
        // Beyond 30 days only daily rollups exist, so snapshots go daily too (latest reading per day).
        const daily = hours > 24 && (response.aggregation === 'sum' || hours > 720)
        const points = daily
          ? response.buckets
              .map(bucket => ({ time: `${bucket.date}T12:00:00.000Z`, value: response.aggregation === 'sum' ? bucket.dailyAggregate?.sum ?? bucket.points.reduce((a, p) => a + p.value, 0) : bucket.dailyAggregate?.last ?? bucket.points.slice(-1)[0]?.value ?? NaN, currency: bucket.points.slice(-1)[0]?.currency ?? null }))
              .filter(point => Number.isFinite(point.value))
          : response.buckets.flatMap(bucket => bucket.points).filter(point => Date.parse(point.time) >= now - hours * 3600000 && Date.parse(point.time) <= now).sort((a, b) => Date.parse(a.time) - Date.parse(b.time))
        if (!cancelled) setSeries({ status: 'ready', points, daily })
      })
      .catch((e) => {
        if (cancelled) return
        if (e instanceof ApiError && e.code === 'plan_limit') setSeries({ status: 'locked', message: e.message })
        else setSeries({ status: 'error' })
      })
    return () => { cancelled = true }
  }, [projectId, metric.metricType, metric.key, hours, now, retry])
  const points = series.status === 'ready' ? series.points : []
  const first = points[0]
  const last = points.slice(-1)[0]
  const currencies = new Set(points.map(point => point.currency?.toUpperCase() ?? 'unknown'))
  const mixed = isMoneyMetric(metric.metricType, metric.key) && currencies.size > 1
  const currency = last?.currency ?? metric.currency
  const format = (value: number, compact = false) => formatMetricValue(metric.metricType, metric.key, value, currency, compact)
  const daily = series.status === 'ready' && series.daily
  const total = daily ? points.reduce((a, p) => a + p.value, 0) : undefined
  const delta = first && last && !mixed ? last.value - first.value : undefined
  const timeLabel = (time: number) => new Date(time).toLocaleString(undefined, hours === 24 ? { hour: 'numeric', minute: '2-digit' } : hours > 2160 ? { month: 'short', year: '2-digit' } : { month: 'short', day: 'numeric' })
  const tooltipLabel = (time: number) => daily ? new Date(time).toLocaleDateString(undefined, { dateStyle: 'medium' }) : new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return <section className={`chart-panel rounded-2xl border border-line bg-surface p-5 sm:p-6 ${wide ? 'lg:col-span-2' : ''}`} aria-label={humanKeyLabel(metric.key)} aria-busy={series.status === 'loading'}>
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0"><h3 className="text-sm font-medium">{humanKeyLabel(metric.key)}</h3><p className="mt-0.5 text-xs text-ink-muted">{metricFamilyLabel(metric.metricType)} · {metricUnit(metric.metricType, metric.key, currency)}</p></div>
      <div className="min-h-12 text-left sm:text-right">
      {series.status === 'loading' ? <><div className="skeleton h-7 w-24 sm:ml-auto" /><div className="skeleton mt-2 h-3 w-36 sm:ml-auto" /></> : <><p className={`metric-number font-mono ${wide ? 'text-3xl' : 'text-2xl'} ${anomaly ? (anomaly.bad ? 'text-bad' : 'text-good') : ''}`}>{total !== undefined && points.length ? format(total) : last ? format(last.value) : '—'}</p><p className="mt-1 text-xs text-ink-muted">{total !== undefined && points.length ? `Total in this range · ${format(last!.value)} today so far` : delta !== undefined && points.length > 1 ? `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${format(Math.abs(delta))} since first sample in this range` : last ? 'Latest sample in this range' : series.status === 'error' ? 'Value unavailable' : 'No value in this range'}</p></>}
      </div>
    </div>
    {anomaly && <p className={`mt-3 flex items-start gap-1.5 text-xs font-medium ${anomaly.bad ? 'text-bad' : 'text-good'}`}>{anomaly.bad ? <TriangleAlert size={14} className="mt-px shrink-0" aria-hidden="true" /> : <Sparkles size={14} className="mt-px shrink-0" aria-hidden="true" />}<span>{anomalyText(anomaly)}</span></p>}
    {series.status === 'loading' ? <div className="skeleton mt-4 h-[200px] w-full" aria-label="Loading chart" /> : series.status === 'locked' ? <div className="chart-empty"><p className="font-medium text-ink">Longer history is part of Pro</p><p>{series.message}</p><Link to="/pricing" className="btn-ghost mt-3">See Pro</Link></div> : series.status === 'error' ? <div className="chart-empty" role="alert"><p className="font-medium text-coral-emphasis">Failed to load</p><p>We couldn’t retrieve this metric.</p><button className="btn-ghost mt-3" onClick={() => setRetry(value => value + 1)}>Retry chart</button></div> : mixed ? <div className="chart-empty"><p className="font-medium">Multiple currencies</p><p>This range includes different currencies. A combined trend would be misleading.</p></div> : !points.length ? <div className="chart-empty"><p className="font-medium text-ink">No data in this range</p><p>Try a longer time range to see earlier samples.</p></div> : <div className="mt-4" role="group" aria-label={`${humanKeyLabel(metric.key)} trend, ${points.length} samples. Latest ${format(last!.value)}.`}>
      <ResponsiveContainer width="100%" height={wide ? 260 : 200}>
        <LineChart accessibilityLayer data={points.map(point => ({ ...point, timestamp: Date.parse(point.time) }))} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="3 5" />
          <XAxis type="number" domain={['dataMin', 'dataMax']} dataKey="timestamp" tickFormatter={timeLabel} tick={{ fontSize: 11, fill: 'var(--color-ink-muted)' }} tickLine={false} axisLine={false} minTickGap={35} />
          <YAxis tickFormatter={value => format(Number(value), true)} tick={{ fontSize: 11, fill: 'var(--color-ink-muted)' }} tickLine={false} axisLine={false} width={64} />
          <Tooltip labelFormatter={value => tooltipLabel(Number(value))} formatter={value => [format(Number(value)), humanKeyLabel(metric.key)]} contentStyle={{ background: 'var(--color-elevated)', border: '1px solid var(--color-line)', borderRadius: 8, color: 'var(--color-ink)', fontSize: 12 }} itemStyle={{ color: 'var(--color-ink)' }} />
          {anomaly && daily && anomaly.kind !== 'silent' && <ReferenceLine y={anomaly.baseline} stroke="var(--color-ink-muted)" strokeDasharray="4 4" label={{ value: 'usual', position: 'insideTopRight', fontSize: 10, fill: 'var(--color-ink-muted)' }} />}
          <Line dataKey="value" type="linear" stroke="var(--color-ink)" strokeWidth={2} dot={points.length === 1 || (daily && points.length <= 31) ? { r: daily ? 2.5 : 4 } : false} activeDot={{ r: 4, stroke: 'var(--color-surface)', strokeWidth: 2 }} isAnimationActive={!reducedMotion} />
        </LineChart>
      </ResponsiveContainer>
    </div>}
    <p className="mt-3 text-xs text-ink-muted">{daily ? (metric.at ? `Daily totals · latest sample ${freshness(metric.at)}` : 'Daily totals') : last ? `Latest sample · ${freshness(last.time)}` : 'Samples shown in your local time'}</p>
  </section>
}

export default function ProjectOverview({ entry, connectors, keys, refreshKey, onSources }: { entry: ProjectListEntry; connectors: ConnectorInstance[]; keys: MetricKey[]; refreshKey: number; onSources: () => void }) {
  const [hours, setHours] = useState(168)
  const [now, setNow] = useState(Date.now)
  useEffect(() => { setNow(Date.now()) }, [refreshKey])
  const unusual = rankedAnomalies(entry)
  const anomalyFor = (m: MetricKey) => unusual.find(a => a.metricType === m.metricType && a.key === m.key)
  // What moved leads, drawn wide; the rest follow in their usual order.
  const rank = (m: MetricKey) => { const i = unusual.findIndex(a => a.metricType === m.metricType && a.key === m.key); return i < 0 ? unusual.length : i }
  const ordered = [...keys].sort((a, b) => rank(a) - rank(b))
  const failing = connectors.some(source => source.status === 'error')
  return <section aria-labelledby="metrics-heading" className="flex flex-col gap-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="metrics-heading" className="text-base font-medium">Metrics</h2>
      {keys.length > 0 && <div className="segmented-control" role="group" aria-label="Time range">{[[24, '24h'], [168, '7d'], [720, '30d'], [2160, '90d'], [8760, '1y']].map(([value, label]) => <button key={value} aria-pressed={hours === value} onClick={() => { setHours(Number(value)); setNow(Date.now()) }}>{label}</button>)}</div>}
    </div>
    {!keys.length
      ? <div className="rounded-2xl border border-dashed border-line-strong px-6 py-12 text-center"><h3 className="font-medium">{failing ? 'A data source needs attention' : connectors.length ? 'Waiting for the first sync' : 'Start monitoring this project'}</h3><p className="mx-auto mt-2 max-w-md text-sm text-ink-muted">{failing ? 'Check the source connection so it can start reporting.' : connectors.length ? 'Your source is set up. Charts appear when it reports its first metric.' : 'Connect a source and its metrics show up here, with trends and anything unusual.'}</p><button className="btn-primary mt-5" onClick={onSources}>{connectors.length ? 'Check data sources' : 'Connect a source'} <ArrowRight size={15} aria-hidden="true" /></button></div>
      : <div className="grid gap-4 lg:grid-cols-2">{ordered.map((metric, i) => <MetricChart key={`${entry.project.id}/${metric.metricType}/${metric.key}`} projectId={entry.project.id} metric={metric} hours={hours} now={now} anomaly={anomalyFor(metric)} wide={i === 0 && (Boolean(anomalyFor(metric)) || ordered.length % 2 === 1)} />)}</div>}
  </section>
}
