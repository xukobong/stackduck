import { ArrowRight } from 'lucide-react'
import { HistoryStrip } from '../portfolio/ProjectsTable'
import type { ProjectListEntry } from '../../lib/contracts'
import { connectorName } from '../../lib/connectors'
import { humanKeyLabel } from '../../lib/format'
import { anomalyText, rankedAnomalies } from '../../lib/insights'
import type { AlertRule, ConnectorInstance } from '../../types'

/**
 * The project at a glance: the 30-day strip, sources and alerts counts, and
 * a plain list of what needs attention right now (firing alerts, failing
 * sources, unusual moves). Quiet when everything is fine.
 */
export default function ProjectSummary({ entry, connectors, rules, onSources, onAlerts }: {
  entry: ProjectListEntry
  connectors: ConnectorInstance[]
  rules: AlertRule[]
  onSources: () => void
  onAlerts: () => void
}) {
  const connected = connectors.filter((c) => c.status === 'connected').length
  const failing = connectors.filter((c) => c.status === 'error')
  const active = rules.filter((r) => r.status === 'active')
  const firing = active.filter((r) => r.triggeredAt)
  const unusual = rankedAnomalies(entry)

  const notes: Array<{ tone: 'red' | 'amber' | 'green'; text: string; action?: { label: string; onClick: () => void } }> = [
    ...firing.map((r) => ({ tone: 'red' as const, text: `Alert firing: ${humanKeyLabel(r.key)} is ${r.condition} ${r.threshold}.`, action: { label: 'Alerts', onClick: onAlerts } })),
    ...failing.map((c) => ({ tone: 'amber' as const, text: `${connectorName(c.type)} isn’t reporting${c.lastError ? `: ${c.lastError}` : '.'}`, action: { label: 'Fix source', onClick: onSources } })),
    ...unusual.map((a) => ({ tone: a.bad ? ('amber' as const) : ('green' as const), text: `${anomalyText(a)}.` })),
  ]

  return (
    <section aria-label="Summary" className="overflow-hidden rounded-2xl border border-line bg-surface">
      <dl className="grid grid-cols-2 gap-px bg-line md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <div className="col-span-2 bg-surface p-5 md:col-span-1">
          <dt className="text-xs text-ink-muted">Last 30 days</dt>
          <dd className="mt-2">{entry.history?.length ? <HistoryStrip days={entry.history} /> : <span className="text-sm text-ink-muted">No history yet</span>}</dd>
        </div>
        <div className="bg-surface p-5">
          <dt className="text-xs text-ink-muted">Sources</dt>
          <dd className="mt-1.5 font-mono text-lg tabular-nums">{connected}<span className="text-ink-muted">/{connectors.length}</span></dd>
          <dd><button className="text-link mt-0.5 inline-flex items-center gap-1 text-xs" onClick={onSources}>{connectors.length ? 'Manage' : 'Connect a source'}<ArrowRight size={12} aria-hidden="true" /></button></dd>
        </div>
        <div className="bg-surface p-5">
          <dt className="text-xs text-ink-muted">Alert rules</dt>
          <dd className={`mt-1.5 font-mono text-lg tabular-nums ${firing.length ? 'text-bad' : ''}`}>{firing.length ? `${firing.length} firing` : active.length}</dd>
          <dd><button className="text-link mt-0.5 inline-flex items-center gap-1 text-xs" onClick={onAlerts}>{active.length ? `${active.length} active` : 'Add a rule'}<ArrowRight size={12} aria-hidden="true" /></button></dd>
        </div>
      </dl>
      {notes.length > 0 && (
        <ul aria-label="Needs attention" className="flex flex-col gap-2.5 border-t border-line px-5 py-4">
          {notes.map((n, i) => (
            <li key={i} className="flex items-start gap-3 text-sm">
              <span className={`status-dot status-${n.tone} mt-1.5 shrink-0`} aria-hidden="true" />
              <span className="min-w-0 flex-1 text-ink-secondary">{n.text}</span>
              {n.action && <button className="text-link shrink-0 text-xs" onClick={n.action.onClick}>{n.action.label}</button>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
