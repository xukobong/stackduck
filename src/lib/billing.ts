import { api, ApiError } from './api'

export interface PlanOffer {
  tier: 'pro'
  period: 'monthly' | 'yearly'
  price: number
  offered: boolean
}

/** What a plan unlocks (mirrors PLAN_LIMITS in backend/src/billing/plan.service.ts). */
export interface PlanLimits {
  pollMinutes: number
  historyDays: number
  chatDigest: boolean
  publicMetrics: boolean
  hideBadge: boolean
}

export interface PlanCatalog {
  plans: PlanOffer[]
  teamsNote: string
  limits?: { free: PlanLimits; pro: PlanLimits }
}

/** Display catalog (no identifiers ever reach the client). */
export async function getPlans(): Promise<PlanCatalog> {
  return api<PlanCatalog>('/v1/billing/plans')
}

/** Intended prices, shown until the server publishes live ones. */
export const FALLBACK_PRICES = { monthly: 9.99, yearly: 107.89 } as const

/** Shown until the API answers (and if it can't); the API's copy wins. */
export const DEFAULT_LIMITS: { free: PlanLimits; pro: PlanLimits } = {
  free: { pollMinutes: 30, historyDays: 90, chatDigest: false, publicMetrics: false, hideBadge: false },
  pro: { pollMinutes: 5, historyDays: 365, chatDigest: true, publicMetrics: true, hideBadge: true },
}

function historyText(days: number): string {
  return days % 365 === 0 ? `${days / 365} year${days === 365 ? '' : 's'}` : `${days} days`
}

/** The Free vs Pro table, derived from the limits the API enforces. */
export function comparisonRows(limits: { free: PlanLimits; pro: PlanLimits }, prices: { monthly: number; yearly: number }) {
  const side = (l: PlanLimits) => ({
    refresh: `Every ${l.pollMinutes} minutes`,
    history: historyText(l.historyDays),
    digest: l.chatDigest ? 'Email + Slack, Discord, or Telegram' : 'Email, daily or weekly',
    page: l.publicMetrics ? `Your metrics shown${l.hideBadge ? ', no badge' : ''}` : 'Status and uptime, with a Stackduck badge',
  })
  const f = side(limits.free)
  const p = side(limits.pro)
  return [
    { label: 'Price', free: '$0', pro: `$${prices.monthly.toFixed(2)}/mo or $${prices.yearly.toFixed(2)}/yr` },
    { label: 'Projects and connectors', free: 'Unlimited, all of them', pro: 'Unlimited, all of them' },
    { label: 'Alerts', free: 'Email, Slack, Discord, Telegram, webhook', pro: 'Email, Slack, Discord, Telegram, webhook' },
    { label: '“What changed” digest', free: f.digest, pro: p.digest },
    { label: 'Data refresh', free: f.refresh, pro: p.refresh },
    { label: 'History', free: f.history, pro: p.history },
    { label: 'Public status page', free: f.page, pro: p.page },
    { label: 'Support', free: 'Community (GitHub issues)', pro: 'Priority' },
  ]
}

/** Starts checkout and navigates to the Kelviq-hosted page. */
export async function startCheckout(period: 'monthly' | 'yearly'): Promise<void> {
  const res = await api<{ checkoutUrl: string }>('/v1/billing/checkout', {
    method: 'POST',
    body: JSON.stringify({ tier: 'pro', period }),
  })
  window.location.href = res.checkoutUrl
}

/** Opens the customer billing portal in a new tab. */
export async function openPortal(): Promise<void> {
  try {
    const res = await api<{ portalUrl: string }>('/v1/billing/portal', { method: 'POST' })
    window.open(res.portalUrl, '_blank', 'noopener')
  } catch (e) {
    throw new Error(
      e instanceof ApiError ? e.message : 'Couldn’t open the billing portal. Try again in a minute.',
    )
  }
}
