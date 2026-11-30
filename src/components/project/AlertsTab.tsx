import { useEffect, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import AlertRuleForm, { type ChannelAvailability } from './AlertRuleForm'
import { api } from '../../lib/api'
import { CHANNEL_META, displayTarget } from '../../lib/alertChannels'
import { describeRule, humanKeyLabel } from '../../lib/format'
import { timeAgo } from '../../lib/time'
import type { AlertFiring, AlertRule, MetricType } from '../../types'

/** What has fired, whether it reached anyone, and when it cleared. */
function AlertHistory({ firings }: { firings: AlertFiring[] | null }) {
  if (firings === null) return <p className="mt-1 text-sm text-ink-muted">Loading history…</p>
  if (!firings.length) {
    return <p className="mt-1 rounded-md bg-inset px-3 py-3 text-sm text-ink-muted">No alerts have fired yet. When one does, you’ll see when it fired, where it was sent, and when it cleared.</p>
  }
  return (
    <ol className="mt-2 flex flex-col">
      {firings.map((f) => (
        <li key={f.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-2.5 text-sm last:border-0">
          <span className="min-w-0">
            <span className={`status-dot ${f.resolvedAt ? 'status-gray' : 'status-red'} mr-2 inline-block`} aria-hidden="true" />
            <span className="font-medium">{humanKeyLabel(f.key)}</span> {f.condition} {f.threshold} — was {Number(f.value.toFixed(2))}
            {' · '}
            {f.delivered
              ? <span className="text-ink-muted">sent via {CHANNEL_META[f.channel]?.label ?? f.channel}</span>
              : <span className="text-bad">not delivered{f.attempts > 1 ? ` (${f.attempts} tries)` : ''}: {f.error}</span>}
          </span>
          <span className="shrink-0 text-xs text-ink-muted" title={new Date(f.firedAt).toLocaleString()}>
            {timeAgo(f.firedAt)}{f.resolvedAt ? ` · cleared ${timeAgo(f.resolvedAt)}` : ' · still firing'}
          </span>
        </li>
      ))}
    </ol>
  )
}

/** Threshold rules for one project, their history, and the rule editor. */
export default function AlertsTab(props: {
  projectId: string
  rules: AlertRule[] | null
  setRules: (update: (rules: AlertRule[] | null) => AlertRule[] | null) => void
  keys: Array<{ metricType: MetricType; key: string }>
  onGoToSources: () => void
}) {
  const { projectId, rules } = props
  const [firings, setFirings] = useState<AlertFiring[] | null>(null)
  const [channels, setChannels] = useState<ChannelAvailability | null>(null)
  const [formFor, setFormFor] = useState<AlertRule | 'new' | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    // History and channel availability are extras: the tab works without them.
    api<{ firings: AlertFiring[] }>(`/v1/projects/${projectId}/alerts/firings`)
      .then((r) => { if (alive) setFirings(r.firings) })
      .catch(() => { if (alive) setFirings([]) })
    api<ChannelAvailability>(`/v1/projects/${projectId}/alerts/channels`)
      .then((r) => { if (alive) setChannels(r) })
      .catch(() => undefined)
    return () => { alive = false }
  }, [projectId])

  async function act(rule: AlertRule, kind: 'toggle' | 'delete') {
    setActionId(rule.id)
    setError(null)
    try {
      if (kind === 'delete') {
        await api(`/v1/projects/${projectId}/alerts/${rule.id}`, { method: 'DELETE' })
        props.setRules((rs) => rs?.filter((x) => x.id !== rule.id) ?? null)
      } else {
        const res = await api<{ rule: AlertRule }>(`/v1/projects/${projectId}/alerts/${rule.id}`, {
          method: 'PATCH', body: JSON.stringify({ status: rule.status === 'active' ? 'muted' : 'active' }),
        })
        props.setRules((rs) => rs?.map((x) => (x.id === rule.id ? res.rule : x)) ?? null)
      }
    } catch {
      setError(`Could not ${kind === 'delete' ? 'delete' : 'update'} this rule. Check your connection and retry.`)
    } finally {
      setActionId(null)
    }
  }

  return (
    <section className="card" aria-labelledby="alerts-heading">
      <h2 id="alerts-heading" className="font-inter text-lg font-semibold">Alerts</h2>
      <p className="mt-1 text-sm text-ink-muted">
        Rules are checked every few minutes and notify you by email, Slack, Discord, Telegram, or webhook when they trip.
        Unusual changes are flagged automatically — rules are for limits you care about.
      </p>

      {rules === null && <p className="mt-3 text-sm text-ink-muted">Loading rules…</p>}
      {rules?.length === 0 && <p className="mt-3 rounded-md border border-line px-3 py-3 text-sm text-ink-muted">No rules yet.</p>}
      {rules !== null && rules.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {rules.map((r) => (
            <li key={r.id} className="flex flex-col gap-3 border-b border-line py-4 last:border-0 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={r.triggeredAt && r.status === 'active' ? 'badge badge-alert' : 'badge'}>{r.status === 'active' ? r.triggeredAt ? 'Firing' : 'Active' : 'Muted'}</span>
                  <span className="text-sm font-medium">{describeRule(r)}</span>
                </div>
                <p className="mt-1 text-xs text-ink-muted">{CHANNEL_META[r.channel]?.label ?? r.channel}: {displayTarget(r.channel, r.channelTarget)}</p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button className="btn-ghost px-2 py-1 text-xs" disabled={actionId !== null} onClick={() => void act(r, 'toggle')}>
                  {actionId === r.id ? 'Updating…' : r.status === 'active' ? 'Mute' : 'Resume'}
                </button>
                <button className="btn-ghost px-2 py-1 text-xs" disabled={actionId !== null} onClick={() => setFormFor(r)}>Edit</button>
                <button className="btn-ghost px-2 py-1 text-xs" disabled={actionId !== null} aria-label={`Delete alert rule: ${humanKeyLabel(r.key)}`} onClick={() => void act(r, 'delete')}>Delete</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-coral-emphasis">{error}</p>}

      {props.keys.length === 0 ? (
        <div className="mt-4 rounded-md border border-line p-3">
          <p className="text-sm font-medium">Connect a source first</p>
          <p className="mt-1 text-sm text-ink-muted">Once a source reports its first metric, you can add a rule for it.</p>
          <button className="btn-ghost mt-2 text-sm" onClick={props.onGoToSources}>Go to data sources <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" /></button>
        </div>
      ) : formFor ? (
        <AlertRuleForm
          key={formFor === 'new' ? 'new' : formFor.id}
          projectId={projectId}
          keys={props.keys}
          editing={formFor === 'new' ? null : formFor}
          channels={channels}
          onCancel={() => setFormFor(null)}
          onSaved={(rule, isNew) => {
            props.setRules((rs) => (isNew ? [...(rs ?? []), rule] : rs?.map((x) => (x.id === rule.id ? rule : x)) ?? null))
            setFormFor(null)
          }}
        />
      ) : (
        <button className="btn-primary mt-4" onClick={() => setFormFor('new')}>New rule</button>
      )}

      <h3 className="mt-6 font-inter text-base font-semibold">History</h3>
      <AlertHistory firings={firings} />
    </section>
  )
}
