import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import CopyButton from '../CopyButton'
import SaJsonUpload from '../SaJsonUpload'
import SupabaseConnectForm from './SupabaseConnectForm'
import ExternalConnectorForm from './ExternalConnectorForm'
import { api, connectErrorMessage } from '../../lib/api'
import { isExternalConnector, type ConnectorType } from '../../lib/connectors'
import type { StripeConnectResult, WebhookConnectResult } from '../../lib/contracts'

type HealthResult = { healthCheck?: { ok: boolean; detail: string }; connector?: unknown }

/**
 * Sets up one connector for a project — the same flow on the "new project"
 * screen and on a project's Data sources tab.
 *
 * - onSaved: the server stored the connector (even if its check failed), so
 *   the caller can refresh its list.
 * - onConnected: the person finished the flow successfully. For Stripe and
 *   webhooks that's after they've seen the endpoint/secret and clicked Done.
 */
export default function ConnectorSetup(props: {
  projectId: string
  type: ConnectorType
  repoUrl?: string | null
  liveUrl?: string | null
  onSaved?: () => void
  onConnected: (type: ConnectorType) => void
  onCancel: () => void
  cancelLabel?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saJson, setSaJson] = useState('')
  const [stripeKey, setStripeKey] = useState('')
  const [stripeWhSecret, setStripeWhSecret] = useState('')
  const [stripeEndpoint, setStripeEndpoint] = useState<string | null>(null)
  const [webhook, setWebhook] = useState<WebhookConnectResult | null>(null)
  const { type } = props
  const cancel = <button type="button" className="btn-ghost" onClick={props.onCancel}>{props.cancelLabel ?? 'Cancel'}</button>

  /** POSTs the connector; returns the result when the provider check passed. */
  async function submit<T extends HealthResult>(body: unknown): Promise<T | null> {
    setError(null)
    setBusy(true)
    try {
      const res = await api<T>(`/v1/projects/${props.projectId}/connectors/${type}`, { method: 'POST', body: JSON.stringify(body) })
      props.onSaved?.()
      if (res.healthCheck && !res.healthCheck.ok) {
        setError(`Saved, but the connection check failed: ${res.healthCheck.detail}`)
        return null
      }
      return res
    } catch (e) {
      setError(connectErrorMessage(e))
      return null
    } finally {
      setBusy(false)
    }
  }

  const errorLine = error && <p role="alert" className="text-sm text-coral-emphasis">{error}</p>

  if (type === 'firebase') {
    return (
      <div className="flex flex-col gap-3">
        <SaJsonUpload disabled={busy} onInvalid={setError} onLoaded={(text) => { setSaJson(text); if (text) setError(null) }} />
        <details className="rounded-lg bg-inset p-3 text-sm">
          <summary className="cursor-pointer font-medium text-ink">What is this?</summary>
          <p className="mt-2 text-ink-muted">
            A service account lets Stackduck read your project. Its access depends on the roles you grant — use
            Authentication Viewer and Logs Viewer as described in the{' '}
            <Link to="/docs/connect/firebase" className="text-link">step-by-step guide</Link>.
          </p>
        </details>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Service-account JSON
          <textarea className="input font-mono text-xs" rows={7} placeholder="Paste the full service-account JSON file…" value={saJson} onChange={(e) => setSaJson(e.target.value)} />
        </label>
        {errorLine}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy || !saJson.trim()} onClick={async () => {
            let parsed: unknown
            try { parsed = JSON.parse(saJson) } catch (e) { setError(connectErrorMessage(e)); return }
            if (await submit({ serviceAccountJson: parsed })) props.onConnected(type)
          }}>{busy ? 'Checking…' : 'Connect and check'}</button>
          {cancel}
        </div>
      </div>
    )
  }

  if (type === 'stripe') {
    if (stripeEndpoint) {
      return (
        <div className="rounded-lg bg-inset p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Stripe webhook endpoint</p>
          <code className="mt-1 block break-all text-sm">{stripeEndpoint}</code>
          <p className="mt-3 text-sm text-ink-muted">
            For instant charge and payout events, add this URL under <strong>Stripe dashboard → Developers → Webhooks</strong>.
            Without it, totals still reconcile every night.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <CopyButton value={stripeEndpoint} label="Copy endpoint" />
            <button className="btn-primary" onClick={() => props.onConnected(type)}>Done</button>
          </div>
        </div>
      )
    }
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-ink-muted">
          A restricted key can only read — it can’t move money or change anything. Create one under
          Developers → API keys with <strong>read</strong> access to charges, balance, and payouts.{' '}
          <Link to="/docs/connect/stripe" className="text-link">Step-by-step guide</Link>
        </p>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Restricted secret key
          <input className="input font-mono text-xs" type="password" autoComplete="off" placeholder="rk_live_… or rk_test_…" value={stripeKey} onChange={(e) => setStripeKey(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          <span>Webhook signing secret <span className="font-normal text-ink-muted">(optional — enables instant events)</span></span>
          <input className="input font-mono text-xs" type="password" autoComplete="off" placeholder="whsec_…" value={stripeWhSecret} onChange={(e) => setStripeWhSecret(e.target.value)} />
        </label>
        {errorLine}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy || !stripeKey.trim()} onClick={async () => {
            const res = await submit<StripeConnectResult>({ apiKey: stripeKey.trim(), ...(stripeWhSecret.trim() ? { webhookSecret: stripeWhSecret.trim() } : {}) })
            if (res) setStripeEndpoint(res.stripeEndpoint)
          }}>{busy ? 'Checking…' : 'Connect and check'}</button>
          {cancel}
        </div>
      </div>
    )
  }

  if (type === 'supabase') {
    return <SupabaseConnectForm busy={busy} error={error} cancelLabel={props.cancelLabel} onCancel={props.onCancel}
      onSubmit={async (body) => { if (await submit(body)) props.onConnected(type) }} />
  }

  if (isExternalConnector(type)) {
    return <ExternalConnectorForm type={type} repoUrl={props.repoUrl ?? undefined} liveUrl={props.liveUrl ?? undefined} busy={busy} error={error}
      onCancel={props.onCancel} onConnect={async (data) => { if (await submit(data)) props.onConnected(type) }} />
  }

  // Generic webhook: generate an address + secret, then show them once.
  if (!webhook) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm">
          Get a private address and signing secret for this project, then send metrics from your backend.{' '}
          <Link to="/docs/connect/webhook" className="text-link">How it works</Link>
        </p>
        {errorLine}
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary" disabled={busy} onClick={async () => {
            const res = await submit<WebhookConnectResult>({})
            if (res) setWebhook(res)
          }}>{busy ? 'Generating…' : 'Generate address and secret'}</button>
          {cancel}
        </div>
      </div>
    )
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-lg bg-inset p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Ingest URL</p>
        <code className="mt-1 block break-all text-sm">{webhook.ingestUrl}</code>
        <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink-muted">Signing secret — shown once</p>
        <code className="mt-1 block break-all text-sm">{webhook.signingSecret}</code>
        <CopyButton value={webhook.signingSecret} label="Copy secret" className="mt-2" />
      </div>
      <pre className="overflow-x-auto rounded-lg bg-inkwell-navy p-4 text-xs text-paper-white">{webhook.snippet.node}</pre>
      <p className="text-sm text-ink-muted">
        This source needs a developer to add a few lines to your backend. It stays “Waiting for first update” until the
        first signed event arrives, then switches on by itself.{' '}
        <Link to="/docs/connect/webhook" className="text-link">Full guide <ArrowRight size={14} className="inline" aria-hidden="true" /></Link>
      </p>
      <div><button className="btn-primary" onClick={() => props.onConnected(type)}>Done</button></div>
    </div>
  )
}
