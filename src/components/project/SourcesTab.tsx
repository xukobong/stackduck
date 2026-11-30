import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import CopyButton from '../CopyButton'
import ConnectorPicker, { useConnectorSuggestions } from '../ConnectorPicker'
import ConnectorSetup from '../connect/ConnectorSetup'
import ReconnectBanner, { needsReconnect } from '../ReconnectBanner'
import { api, ingestUrlFor, stripeUrlFor } from '../../lib/api'
import { connectedMessage, connectorName, type ConnectorType } from '../../lib/connectors'
import { connectorStatus, humanKeyLabel, metricFamilyLabel } from '../../lib/format'
import { timeAgo } from '../../lib/time'
import type { ConnectorInstance, MetricType, Project } from '../../types'

/** "new data 12m ago · last checked 1h ago" — segments omitted when there's nothing to report. */
export function connectorActivity(c: ConnectorInstance): string | null {
  const polled = timeAgo(c.lastFetchedAt)
  const checked = timeAgo(c.lastHealthCheck)
  const parts: string[] = []
  if (c.fetchMode === 'poll' && polled) parts.push(`new data ${polled}`)
  if (checked) parts.push(`last checked ${checked}`)
  return parts.length ? parts.join(' · ') : null
}

/** "Users: total, signups" from live keys, or just the family names before data arrives. */
function reportingFor(c: ConnectorInstance, keys: Array<{ metricType: MetricType; key: string }>): string {
  const fams = [...new Set(c.capabilities.map(metricFamilyLabel))]
  return fams
    .map((f) => {
      const ks = keys.filter((k) => metricFamilyLabel(k.metricType) === f).map((k) => humanKeyLabel(k.key))
      return ks.length ? `${f}: ${ks.join(', ')}` : f
    })
    .join(' · ')
}

/** Connected sources, their health, and adding a new one. */
export default function SourcesTab(props: {
  project: Project
  connectors: ConnectorInstance[] | null
  keys: Array<{ metricType: MetricType; key: string }>
  onReload: () => Promise<void>
  onToast: (msg: string) => void
}) {
  const { project, connectors, keys } = props
  const [setup, setSetup] = useState<ConnectorType | null>(null)
  const [showPicker, setShowPicker] = useState(false)
  const [healthBusy, setHealthBusy] = useState<string | null>(null)
  const [healthErrors, setHealthErrors] = useState<Record<string, string>>({})
  const suggestions = useConnectorSuggestions(project.id, connectors?.length)
  const has = (connectors?.length ?? 0) > 0

  function choose(type: ConnectorType) {
    setSetup(type)
    setShowPicker(false)
  }

  async function runHealthcheck(connectorId: string) {
    setHealthBusy(connectorId)
    setHealthErrors((e) => ({ ...e, [connectorId]: '' }))
    try {
      const result = await api<{ healthCheck: { ok: boolean; detail: string } }>(
        `/v1/projects/${project.id}/connectors/${connectorId}/healthcheck`, { method: 'POST' })
      if (!result.healthCheck.ok) setHealthErrors((e) => ({ ...e, [connectorId]: result.healthCheck.detail }))
      await props.onReload()
    } catch {
      setHealthErrors((e) => ({ ...e, [connectorId]: 'Could not reach the connector service. Check your connection and try again.' }))
    } finally {
      setHealthBusy(null)
    }
  }

  return (
    <section className="card" aria-labelledby="sources-heading">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="sources-heading" className="font-inter text-lg font-semibold">Data sources</h2>
          <Link to="/docs/connect" target="_blank" rel="noreferrer" className="text-link text-sm">How to get your credentials <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" /></Link>
        </div>
        {has && !setup && (
          <button className="btn-ghost shrink-0 text-sm" onClick={() => setShowPicker((s) => !s)} aria-expanded={showPicker}>
            {showPicker ? 'Close' : 'Add source'}
          </button>
        )}
      </div>

      {connectors === null && <p className="mt-3 text-sm text-ink-muted">Loading sources…</p>}

      {!setup && (showPicker || (connectors !== null && !has)) && (
        <div className={has ? 'mt-4 border-t border-line pt-4' : 'mt-5 rounded-lg border border-line p-4'}>
          {!has && <p className="mb-3 text-sm font-medium">No live data yet — pick a source to connect.</p>}
          <ConnectorPicker
            suggestions={suggestions}
            connectedTypes={(connectors ?? []).filter((c) => c.status !== 'error').map((c) => c.type)}
            failedTypes={(connectors ?? []).filter((c) => c.status === 'error').map((c) => c.type)}
            onSelect={choose}
          />
        </div>
      )}

      {setup && (
        <div className="mt-4 rounded-lg border border-line p-4">
          <h3 className="mb-3 text-sm font-semibold">Connect {connectorName(setup)}</h3>
          <ConnectorSetup
            projectId={project.id}
            type={setup}
            repoUrl={project.repoUrl}
            liveUrl={project.liveUrl}
            onSaved={() => void props.onReload()}
            onConnected={(type) => { setSetup(null); props.onToast(connectedMessage(type)) }}
            onCancel={() => setSetup(null)}
          />
        </div>
      )}

      <ul className="mt-3 flex flex-col">
        {connectors?.map((c) => {
          const st = connectorStatus(c.status)
          const activity = connectorActivity(c)
          const pushAddress = c.type === 'generic-webhook' ? ingestUrlFor(c.id) : c.type === 'stripe' ? stripeUrlFor(c.id) : null
          return (
            <li key={c.id} className="border-b border-line py-4 last:border-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className={`status-dot ${st.dot}`} aria-hidden="true" />
                  <span className="text-sm font-semibold">{connectorName(c.type)}</span>
                </div>
                {c.fetchMode !== 'push' && (
                  <button className="btn-ghost text-sm" disabled={healthBusy === c.id} onClick={() => void runHealthcheck(c.id)}>
                    {healthBusy === c.id ? 'Checking…' : 'Check again'}
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm font-medium">{st.headline}</p>
              {c.status === 'error' && needsReconnect(c.lastError) && (
                <ReconnectBanner connectorType={c.type} onReconnect={() => choose(c.type as ConnectorType)} />
              )}
              {c.status === 'error' && !needsReconnect(c.lastError) && (
                <div role="status" className="mt-2 rounded-md border border-coral-emphasis/30 bg-coral-emphasis/5 px-3 py-2">
                  <p className="text-sm text-coral-emphasis">{healthErrors[c.id] || c.lastError || 'The last connection check failed. Check credentials and provider permissions.'}</p>
                  <p className="mt-1 text-xs text-ink-muted">Re-enter credentials with Add source, or use Check again to retry.</p>
                </div>
              )}
              {healthErrors[c.id] && c.status !== 'error' && <p role="alert" className="mt-2 text-sm text-coral-emphasis">{healthErrors[c.id]}</p>}
              <p className="mt-1 text-xs text-ink-muted">Reporting · {reportingFor(c, keys)}</p>
              <p className="mt-1 text-xs text-ink-muted">{activity ?? 'No updates yet'}</p>
              {c.status === 'pending' && (
                <p className="mt-2 text-sm text-ink-muted">
                  {c.fetchMode === 'poll'
                    ? 'The first scheduled check will pick this up shortly.'
                    : 'Send your first update to the address below — it switches on by itself once it arrives.'}
                </p>
              )}
              {pushAddress && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="break-all text-xs">{pushAddress}</code>
                  <CopyButton value={pushAddress} label="Copy endpoint" />
                </div>
              )}
              {c.type === 'stripe' && c.status === 'connected' && keys.length === 0 && (
                <p className="mt-2 text-sm text-ink-muted">Instant events arrive once the address above is registered in Stripe; totals land every night.</p>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
