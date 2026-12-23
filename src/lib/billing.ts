import { api, ApiError } from './api'

export interface PlanOffer {
  tier: 'pro'
  period: 'monthly' | 'yearly'
  price: number
  offered: boolean
}

/** What a plan unlocks (mirrors PLAN_LIMITS in backend/src/billing/plan.service.ts). */
export type AlertChannelName = 'email' | 'webhook' | 'slack' | 'discord' | 'telegram'

export interface PlanLimits {
  /** Null means unlimited. */
  maxProjects: number | null
  pollMinutes: number
  historyDays: number
  alertChannels: readonly AlertChannelName[]
  dailyDigest: boolean
  chatDigest: boolean
  publicMetrics: boolean
  hideBadge: boolean
}

export interface PlanCatalog {
  plans: PlanOffer[]
  teamsNote: string
  limits?: { free: PlanLimits; pro: PlanLimits }
  /** False during early access (everyone gets Pro). Older APIs omit it. */
  billingEnforced?: boolean
}

/** Display catalog (no identifiers ever reach the client). */
export async function getPlans(): Promise<PlanCatalog> {
  return api<PlanCatalog>('/v1/billing/plans')
}

/** Intended prices, shown until the server publishes live ones. */
export const FALLBACK_PRICES = { monthly: 8, yearly: 80 } as const

/** $8 for whole dollars, $8.50 otherwise. */
export function formatPrice(amount: number): string {
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`
}

/** Shown until the API answers (and if it can't); the API's copy wins. */
export const DEFAULT_LIMITS: { free: PlanLimits; pro: PlanLimits } = {
  free: { maxProjects: 3, pollMinutes: 60, historyDays: 30, alertChannels: ['email'], dailyDigest: false, chatDigest: false, publicMetrics: false, hideBadge: false },
  pro: { maxProjects: null, pollMinutes: 5, historyDays: 365, alertChannels: ['email', 'webhook', 'slack', 'discord', 'telegram'], dailyDigest: true, chatDigest: true, publicMetrics: true, hideBadge: true },
}

export function historyText(days: number): string {
  return days % 365 === 0 ? `${days / 365} year${days === 365 ? '' : 's'}` : `${days} days`
}

/** "every 5 minutes", "hourly", "every 2 hours" */
export function refreshText(minutes: number): string {
  if (minutes === 60) return 'hourly'
  if (minutes % 60 === 0) return `every ${minutes / 60} hours`
  return `every ${minutes} minutes`
}

export function projectsText(max: number | null): string {
  return max === null ? 'Unlimited projects' : `Up to ${max} projects`
}

const CHANNEL_LABEL: Record<AlertChannelName, string> = { email: 'email', webhook: 'webhook', slack: 'Slack', discord: 'Discord', telegram: 'Telegram' }

/** "Email" or "Email, Slack, Discord, Telegram, webhook" */
export function alertsText(channels: readonly AlertChannelName[]): string {
  const order: AlertChannelName[] = ['email', 'slack', 'discord', 'telegram', 'webhook']
  const names = order.filter((c) => channels.includes(c)).map((c) => CHANNEL_LABEL[c])
  const text = names.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Server limits over the defaults, so a field an older API lacks keeps its default. */
export function withDefaults(limits?: Partial<{ free: Partial<PlanLimits>; pro: Partial<PlanLimits> }>): { free: PlanLimits; pro: PlanLimits } {
  return { free: { ...DEFAULT_LIMITS.free, ...limits?.free }, pro: { ...DEFAULT_LIMITS.pro, ...limits?.pro } }
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

/** The Free vs Pro table, derived from the limits the API enforces. */
export function comparisonRows(limits: { free: PlanLimits; pro: PlanLimits }, prices: { monthly: number; yearly: number }) {
  const side = (l: PlanLimits) => ({
    projects: l.maxProjects === null ? 'Unlimited' : `Up to ${l.maxProjects}`,
    alerts: alertsText(l.alertChannels),
    refresh: cap(refreshText(l.pollMinutes)),
    history: historyText(l.historyDays),
    digest: `${l.dailyDigest ? 'Daily or weekly' : 'Weekly'}, by email${l.chatDigest ? ', Slack, Discord, or Telegram' : ''}`,
    page: l.publicMetrics ? `Your metrics shown${l.hideBadge ? ', no badge' : ''}` : 'Status and uptime, with a Stackduck badge',
  })
  const f = side(limits.free)
  const p = side(limits.pro)
  return [
    { label: 'Price', free: '$0', pro: `${formatPrice(prices.monthly)}/mo or ${formatPrice(prices.yearly)}/yr` },
    { label: 'Projects', free: f.projects, pro: p.projects },
    { label: 'Connectors', free: 'All of them', pro: 'All of them' },
    { label: 'Unusual-change detection', free: 'Included', pro: 'Included' },
    { label: 'Alerts', free: f.alerts, pro: p.alerts },
    { label: '“What changed” digest', free: f.digest, pro: p.digest },
    { label: 'Data refresh', free: f.refresh, pro: p.refresh },
    { label: 'History', free: f.history, pro: p.history },
    { label: 'Public status page', free: f.page, pro: p.page },
    { label: 'Support', free: 'Community (GitHub issues)', pro: 'Priority' },
  ]
}

/** Starts checkout and navigates to the Bachs-hosted payment page. */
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
