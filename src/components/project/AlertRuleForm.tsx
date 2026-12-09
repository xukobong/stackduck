import { useState } from 'react'
import { Link } from 'react-router-dom'
import DurationPicker from '../ui/duration-picker'
import { api, ApiError } from '../../lib/api'
import { CHANNEL_META, CHANNEL_ORDER } from '../../lib/alertChannels'
import { humanKeyLabel, metricFamilyLabel } from '../../lib/format'
import { usePlan } from '../../lib/plan'
import type { AlertChannel, AlertRule, MetricType } from '../../types'

export interface ChannelAvailability { telegram: boolean; telegramBot: string | null }

/** Create or edit one threshold rule, with a test send before saving. */
export default function AlertRuleForm(props: {
  projectId: string
  keys: Array<{ metricType: MetricType; key: string }>
  editing: AlertRule | null
  channels: ChannelAvailability | null
  onSaved: (rule: AlertRule, isNew: boolean) => void
  onCancel: () => void
}) {
  const r = props.editing
  const [ruleKey, setRuleKey] = useState(r ? `${r.metricType}/${r.key}` : '')
  const [condition, setCondition] = useState<'above' | 'below'>(r?.condition ?? 'above')
  const [threshold, setThreshold] = useState(r ? String(r.threshold) : '')
  const [windowMinutes, setWindowMinutes] = useState(r?.windowMinutes ?? 15)
  const [channel, setChannel] = useState<AlertChannel>(r?.channel ?? 'email')
  const [target, setTarget] = useState(r?.channelTarget ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [test, setTest] = useState<{ busy: boolean; msg: string | null; ok: boolean }>({ busy: false, msg: null, ok: false })
  const plan = usePlan()
  const allowed = (c: AlertChannel) => !plan?.alertChannels || plan.alertChannels.includes(c)
  const locked = !allowed(channel)
  const meta = CHANNEL_META[channel]
  const ready = Boolean(ruleKey && threshold.trim() && target.trim() && windowMinutes >= 1) && !locked

  async function save() {
    if (!ready) return
    const value = Number(threshold)
    if (!Number.isFinite(value)) { setError('Enter a number for the threshold.'); return }
    const [metricType, ...keyParts] = ruleKey.split('/')
    const body = { metricType, key: keyParts.join('/'), condition, threshold: value, windowMinutes, channel, channelTarget: target.trim() }
    setBusy(true)
    setError(null)
    try {
      const res = r
        ? await api<{ rule: AlertRule }>(`/v1/projects/${props.projectId}/alerts/${r.id}`, { method: 'PATCH', body: JSON.stringify(body) })
        : await api<{ rule: AlertRule }>(`/v1/projects/${props.projectId}/alerts`, { method: 'POST', body: JSON.stringify(body) })
      props.onSaved(res.rule, !r)
    } catch (e) {
      setError(e instanceof ApiError && e.status === 400 ? e.message : 'Couldn’t save the rule. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  async function sendTest() {
    setTest({ busy: true, msg: null, ok: false })
    try {
      await api(`/v1/projects/${props.projectId}/alerts/test`, { method: 'POST', body: JSON.stringify({ channel, channelTarget: target.trim() }) })
      setTest({ busy: false, msg: `Test sent to ${meta.label}. Check that it arrived.`, ok: true })
    } catch (e) {
      setTest({ busy: false, msg: e instanceof ApiError ? e.message : 'Couldn’t send the test. Try again.', ok: false })
    }
  }

  return (
    <form className="mt-4 rounded-lg bg-inset p-4" onSubmit={(e) => { e.preventDefault(); void save() }}>
      <p className="text-sm font-semibold">{r ? 'Edit rule' : 'New rule'}</p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Metric
          <select className="input" required value={ruleKey} onChange={(e) => setRuleKey(e.target.value)}>
            <option value="">Choose…</option>
            {props.keys.map((k) => (
              <option key={`${k.metricType}/${k.key}`} value={`${k.metricType}/${k.key}`}>{metricFamilyLabel(k.metricType)} — {humanKeyLabel(k.key)}</option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Condition
            <select className="input" value={condition} onChange={(e) => setCondition(e.target.value as 'above' | 'below')}>
              <option value="above">above</option>
              <option value="below">below</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            Threshold
            <input className="input" type="number" step="any" required placeholder="e.g. 5" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
          </label>
        </div>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Evaluate over
          <DurationPicker value={{ hours: Math.floor(windowMinutes / 60), minutes: windowMinutes % 60 }}
            onChange={(d) => setWindowMinutes(Math.max(1, d.hours * 60 + d.minutes))} maxHours={24} hoursLabel="h" minutesLabel="m" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Send to
            <select className="input" value={channel} onChange={(e) => { setChannel(e.target.value as AlertChannel); setTest({ busy: false, msg: null, ok: false }) }}>
              {CHANNEL_ORDER.filter((c) => c !== 'telegram' || props.channels?.telegram || channel === 'telegram').map((c) => <option key={c} value={c} disabled={!allowed(c) && c !== channel}>{CHANNEL_META[c].label}{allowed(c) ? '' : ' (Pro)'}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-medium">
            {meta.targetLabel}
            <input className="input" type={meta.inputType} inputMode={channel === 'telegram' ? 'numeric' : undefined} required
              placeholder={meta.placeholder} value={target} onChange={(e) => setTarget(e.target.value)} aria-describedby="channel-hint" />
          </label>
        </div>
      </div>
      <p id="channel-hint" className="mt-2 text-xs text-ink-muted">
        {locked
          ? <>{meta.label} alerts are part of Pro. Until you upgrade, this rule's alerts go to your account email. <Link className="text-link" to="/pricing">See Pro</Link></>
          : meta.hint}
        {!locked && channel === 'telegram' && props.channels?.telegramBot && <> Bot: <a className="text-link" href={`https://t.me/${props.channels.telegramBot}`} target="_blank" rel="noreferrer">@{props.channels.telegramBot}</a>.</>}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-ghost px-3 py-1.5 text-sm" disabled={test.busy || !target.trim() || locked} onClick={() => void sendTest()}>{test.busy ? 'Sending test…' : 'Send a test'}</button>
        {test.msg && <p role="status" className={`text-xs ${test.ok ? 'text-good' : 'text-bad'}`}>{test.msg}</p>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-coral-emphasis">{error}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={busy || !ready}>{busy ? 'Saving…' : r ? 'Save changes' : 'Save rule'}</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={props.onCancel}>Cancel</button>
      </div>
    </form>
  )
}
