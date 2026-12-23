import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { openPortal } from '../lib/billing'
import { refreshPlan } from '../lib/plan'
import { useAuthUser } from '../lib/useAuthUser'
import PortfolioCta from '../components/PortfolioCta'

type State = 'checking' | 'pro' | 'waiting'

/**
 * Where Bachs sends people after checkout. Pro is never granted from this
 * redirect: the page waits for the subscription webhook to reach the API.
 */
export default function BillingSuccess() {
  const user = useAuthUser()
  const [state, setState] = useState<State>('checking')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    let alive = true
    let tries = 0
    const check = async () => {
      tries += 1
      const plan = await refreshPlan().catch(() => null)
      if (!alive) return
      if (plan?.plan === 'pro' && plan.subscription) return setState('pro')
      if (tries >= 20) return setState('waiting')
      timer = window.setTimeout(() => void check(), 2000)
    }
    let timer = window.setTimeout(() => void check(), 0)
    return () => { alive = false; window.clearTimeout(timer) }
  }, [user])

  async function manage() {
    setBusy(true); setError(null)
    try { await openPortal() } catch (err) { setError(err instanceof Error ? err.message : 'Couldn’t open billing. Try again.') } finally { setBusy(false) }
  }

  const title = state === 'pro' ? 'You’re on Pro' : state === 'checking' ? 'Confirming your payment' : 'Payment received, still confirming'
  const body = state === 'pro'
    ? 'Your projects now refresh every 5 minutes, keep a year of history, and can alert on every channel.'
    : state === 'checking'
      ? 'This usually takes a few seconds. You can leave this page; Pro turns on as soon as the payment clears.'
      : 'Your payment is taking longer than usual to confirm. Pro turns on by itself once it does, and you’ll find the receipt in the billing portal.'

  return <div className="utility-panel">
    <p className="text-xs font-medium text-ink-muted">Billing</p>
    <h1 className="workspace-title" aria-live="polite">{title}</h1>
    <p className="mt-3 text-sm leading-relaxed text-ink-muted">{body}</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3"><PortfolioCta />{user && state !== 'checking' && <button className="btn-ghost" disabled={busy} onClick={() => void manage()}>{busy ? 'Opening…' : 'Manage billing'}</button>}</div>
    {error && <p role="alert" className="mt-4 text-sm text-coral-emphasis">{error}</p>}
    <Link to="/pricing" className="text-link mt-5 inline-flex min-h-11 items-center text-sm">Back to pricing</Link>
  </div>
}
