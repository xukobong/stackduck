import { Link } from 'react-router-dom'
import ActionMenu from '../ActionMenu'
import { Sparkline, TrendDelta, deltaTone } from '../Sparkline'
import type { DayState, ProjectListEntry } from '../../lib/contracts'
import type { MetricType } from '../../types'
import { humanKeyLabel } from '../../lib/format'
import { anomalyShort, anomalyText, projectHealth, rankedAnomalies } from '../../lib/insights'
import { formatMetricValue } from '../../lib/metricPresentation'
import { lastSampleAt, shortAge } from '../../lib/portfolio'

const COLUMNS: Array<{ type: MetricType; label: string }> = [
  { type: 'user_metrics', label: 'Users' },
  { type: 'revenue_metrics', label: 'Revenue' },
  { type: 'error_metrics', label: 'Errors' },
]

/** Shared column template so the header and every row line up. */
const GRID = 'md:grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_repeat(3,minmax(0,0.9fr))_minmax(0,1.25fr)_3.5rem_2.5rem] md:items-center md:gap-4'

const CELL: Record<DayState, string> = { ok: 'bg-mint-pulse', alert: 'bg-coral-emphasis', none: 'bg-line' }

/** The 30-day strip: one bar per day, green when data arrived, red when an alert was breaching. */
export function HistoryStrip({ days, compact = false }: { days: DayState[]; compact?: boolean }) {
  const alerts = days.filter((d) => d === 'alert').length
  const reporting = days.filter((d) => d !== 'none').length
  const summary = `${reporting} of ${days.length} days with data${alerts ? `, alerts on ${alerts} day${alerts === 1 ? '' : 's'}` : ''}`
  return (
    <span className="flex min-w-0 items-center gap-3" title={summary}>
      <span className="flex h-4 w-[119px] min-w-0 shrink items-stretch gap-px" aria-hidden="true">
        {days.map((d, i) => <span key={i} className={`min-w-px flex-1 rounded-[1px] ${CELL[d]}`} />)}
      </span>
      <span className="sr-only">{summary}</span>
      <span aria-hidden="true" className={`whitespace-nowrap font-mono text-xs text-ink-muted${compact ? ' md:max-xl:hidden' : ''}`}>{alerts ? `${alerts} alert${alerts === 1 ? '' : 's'}` : `${reporting}/${days.length}`}</span>
    </span>
  )
}

function MetricCell({ entry, type, label }: { entry: ProjectListEntry; type: MetricType; label: string }) {
  const metric = entry.keyMetrics.find((m) => m.metricType === type)
  if (!metric) return <span className="hidden text-right text-sm text-ink-muted md:block">—</span>
  const trend = entry.trends?.find((t) => t.metricType === metric.metricType && t.key === metric.key)
  return (
    <span className="flex items-baseline justify-between gap-3 md:flex-col md:items-end md:gap-1" title={humanKeyLabel(metric.key)}>
      <span className="text-xs text-ink-muted md:sr-only">{label}</span>
      <span className="flex items-center gap-2">
        {trend && <span className="hidden xl:block"><Sparkline values={trend.spark} tone={deltaTone(trend.deltaPct, trend.polarity)} width={44} height={16} /></span>}
        <span className="metric-number font-mono text-sm tabular-nums">{formatMetricValue(metric.metricType, metric.key, metric.value, metric.currency, true)}</span>
      </span>
      {trend && <span className="hidden md:block"><TrendDelta trend={trend} /></span>}
    </span>
  )
}

export default function ProjectsTable({ entries, onRemove }: { entries: ProjectListEntry[]; onRemove: (entry: ProjectListEntry) => void }) {
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-line bg-surface">
      <div aria-hidden="true" className={`hidden border-b border-line px-5 py-2.5 text-xs text-ink-muted ${GRID}`}>
        <span>Project</span>
        <span>Status</span>
        {COLUMNS.map((c) => <span key={c.type} className="text-right">{c.label}</span>)}
        <span>Last 30 days</span>
        <span className="text-right">Data</span>
        <span></span>
      </div>
      <ul aria-label="Projects">
        {entries.map((entry) => {
          const { project } = entry
          const health = projectHealth(entry)
          const at = lastSampleAt(entry)
          const hasMetrics = entry.keyMetrics.length > 0
          const anomaly = rankedAnomalies(entry)[0]
          return (
            <li key={project.id} className={`relative flex flex-col gap-3 border-b border-line px-5 py-4 transition-colors last:border-b-0 hover:bg-inset/60 ${GRID}`}>
              <span className="min-w-0 pr-10 md:pr-0">
                <Link to={`/projects/${project.id}`} className="block truncate text-sm font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none">
                  {project.name}
                </Link>
                {entry.outsidePlan && (
                  <span className="relative z-10 block truncate text-xs text-ink-muted">
                    Not refreshing on Free · <Link className="text-link" to="/pricing">Upgrade</Link>
                  </span>
                )}
                <span className="block truncate text-xs text-ink-muted">
                  {[project.status !== 'active' ? project.status[0].toUpperCase() + project.status.slice(1) : null, project.environment, ...(project.stackTags ?? [])].filter(Boolean).join(' · ') || 'No details yet'}
                </span>
              </span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-2 text-sm text-ink-secondary">
                  <span className={`status-dot status-${health.tone} shrink-0`} aria-hidden="true" />
                  <span className="truncate first-letter:uppercase">{health.tone === 'amber' && entry.homeStatus === 'amber' ? 'Source failing' : health.label}</span>
                </span>
                {anomaly && <span className={`mt-0.5 block truncate pl-[18px] text-xs ${anomaly.bad ? 'text-bad' : 'text-good'}`} title={anomalyText(anomaly)}>{anomalyShort(anomaly)}<span className="sr-only">: {anomalyText(anomaly)}</span></span>}
              </span>
              {hasMetrics
                ? COLUMNS.map((c) => <MetricCell key={c.type} entry={entry} type={c.type} label={c.label} />)
                : <span className="text-sm text-ink-muted md:col-span-3">{entry.connectorStatuses.length ? 'Waiting for the first sync' : <Link to={`/projects/${project.id}?tab=sources`} className="text-link relative z-10">Connect a source</Link>}</span>}
              <span className="min-w-0">{entry.history?.length ? <HistoryStrip days={entry.history} compact /> : <span className="text-xs text-ink-muted">—</span>}</span>
              <span className="hidden text-right font-mono text-xs text-ink-muted md:block" title={at ? new Date(at).toLocaleString() : 'No data yet'}>
                <span className="sr-only">Last data </span>{shortAge(at)}
              </span>
              <span className="absolute right-3 top-3 z-10 md:static md:flex md:justify-end">
                <ActionMenu label={`Actions for ${project.name}`} actions={[{ label: 'Remove project…', destructive: true, onSelect: () => onRemove(entry) }]} />
              </span>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
