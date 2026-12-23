import { useState } from 'react'
import { Link } from 'react-router-dom'
import { openPortal } from '../lib/billing'
import type { PlanInfo } from '../lib/plan'

const STATUS: Record<string, string> = {
  trialing: 'Trial', active: 'Active', past_due: 'Payment failed, retrying', unpaid: 'Unpaid', canceled: 'Canceled', paused: 'Paused',
}

function fmt(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The Account page's plan block: what the user has, when it renews or ends, and the Bachs billing portal. */
export default function PlanSetting({ plan }: { plan: PlanInfo }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const sub = plan.subscription
  const keeps = sub && ['trialing', 'active', 'past_due'].includes(sub.status)

  async function manage() {
    setBusy(true); setError(null)
    try { await openPortal() } catch (e) { setError(e instanceof Error ? e.message : 'Couldn’t open billing. Try again.') } finally { setBusy(false) }
  }

  let line = 'Free plan'
  if (plan.plan === 'pro' && sub && keeps) {
    line = `Pro, billed ${sub.period}`
  } else if (plan.plan === 'pro') {
    line = 'Pro'
  }
  let when: string | null = null
  if (sub?.currentPeriodEnd && keeps) {
    when = sub.cancelAtPeriodEnd ? `Ends on ${fmt(sub.currentPeriodEnd)}` : `Renews on ${fmt(sub.currentPeriodEnd)}`
  }

  return (
    <div>
      <dl className="grid gap-4 sm:grid-cols-2">
        <div>
          <dt className="font-inter text-xs font-medium text-ink-muted">Plan</dt>
          <dd className="mt-1 font-inter text-sm font-normal text-ink">{line}</dd>
        </div>
        {sub && (
          <div>
            <dt className="font-inter text-xs font-medium text-ink-muted">Subscription</dt>
            <dd className="mt-1 font-inter text-sm font-normal text-ink">
              {STATUS[sub.status] ?? sub.status}{when ? ` · ${when}` : ''}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-5 flex flex-wrap gap-3">
        {sub && <button type="button" className="btn-ghost" disabled={busy} onClick={() => void manage()}>{busy ? 'Opening…' : 'Manage billing'}</button>}
        {!keeps && <Link to="/pricing" className="btn-primary">Upgrade to Pro</Link>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-coral-emphasis">{error}</p>}
    </div>
  )
}
