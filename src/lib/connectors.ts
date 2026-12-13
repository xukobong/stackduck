import { Activity, Cloud, CreditCard, Database, GitBranch, Radio, ShieldAlert, type IconType } from '../components/icons'
import labels from './metric-labels.json'

/**
 * The one place connector metadata lives: names, icons, picker copy, docs,
 * and the token form for API-token connectors. Display names come from
 * metric-labels.json, which the backend shares (see backend test).
 */

export type ConnectorType = 'firebase' | 'supabase' | 'stripe' | 'generic-webhook' | 'sentry' | 'github-actions' | 'posthog' | 'betterstack' | 'vercel'
export type ExternalConnectorType = 'sentry' | 'github-actions' | 'posthog' | 'betterstack' | 'vercel'
export type ConnectorGroup = 'Database' | 'Revenue' | 'Monitoring' | 'Analytics' | 'Uptime' | 'Webhooks'

export interface ConnectorMeta {
  type: ConnectorType
  name: string
  group: ConnectorGroup
  blurb: string
  icon: IconType
  docsPath?: string
  /** Token form copy, for connectors set up with a provider API token. */
  form?: { description: string; tokenLabel: string; tokenHint: string }
}

const name = (t: ConnectorType) => (labels.connectors as Record<string, string>)[t] ?? t

export const CONNECTORS: Record<ConnectorType, ConnectorMeta> = {
  firebase: { type: 'firebase', name: name('firebase'), group: 'Database', blurb: 'Auth users and error logs.', icon: Database, docsPath: '/docs/connect/firebase' },
  supabase: { type: 'supabase', name: name('supabase'), group: 'Database', blurb: 'Users, signups and active users.', icon: Database, docsPath: '/docs/connect/supabase' },
  stripe: { type: 'stripe', name: name('stripe'), group: 'Revenue', blurb: 'Charges, payouts and revenue.', icon: CreditCard, docsPath: '/docs/connect/stripe' },
  sentry: {
    type: 'sentry', name: name('sentry'), group: 'Monitoring', blurb: 'Recent error events and trends.', icon: ShieldAlert,
    form: { description: 'Read project error-event totals from the last 24 hours.', tokenLabel: 'Sentry auth token', tokenHint: 'Create a token with project:read access.' },
  },
  'github-actions': {
    type: 'github-actions', name: name('github-actions'), group: 'Monitoring', blurb: 'Workflow runs and failures.', icon: GitBranch,
    form: { description: 'Read recent workflow run and failure counts. Grant read-only Actions access.', tokenLabel: 'GitHub token', tokenHint: 'A fine-grained token with Actions: read and repository metadata access.' },
  },
  vercel: {
    type: 'vercel', name: name('vercel'), group: 'Monitoring', blurb: 'Recent deployment status and failures.', icon: Cloud,
    form: { description: 'Read deployment status and failures for one Vercel project.', tokenLabel: 'Vercel access token', tokenHint: 'Use a token scoped to the team and project you want to monitor.' },
  },
  posthog: {
    type: 'posthog', name: name('posthog'), group: 'Analytics', blurb: '30-day active users and event volume.', icon: Activity,
    form: { description: 'Read 30-day active users and events from the last 24 hours.', tokenLabel: 'PostHog personal API key', tokenHint: 'Grant query:read and read access to the selected project.' },
  },
  betterstack: {
    type: 'betterstack', name: name('betterstack'), group: 'Uptime', blurb: 'Live monitor availability status.', icon: Activity,
    form: { description: 'Match an existing Better Stack Uptime monitor and report whether it is up or down.', tokenLabel: 'Better Stack Uptime API token', tokenHint: 'Use a read-only Uptime API token for the team that owns this monitor.' },
  },
  'generic-webhook': { type: 'generic-webhook', name: name('generic-webhook'), group: 'Webhooks', blurb: 'Send signed events from your backend.', icon: Radio, docsPath: '/docs/connect/webhook' },
}

/** Catalog order for the picker. */
export const CONNECTOR_ORDER: ConnectorType[] = ['firebase', 'supabase', 'stripe', 'sentry', 'github-actions', 'vercel', 'posthog', 'betterstack', 'generic-webhook']

/** Not built yet — shown under "Coming soon" so people can say what they need. */
export const COMING_SOON: Array<{ name: string; group: ConnectorGroup }> = [
  { name: 'Postgres', group: 'Database' },
  { name: 'More databases', group: 'Database' },
  { name: 'Flutterwave', group: 'Revenue' },
  { name: 'Paystack', group: 'Revenue' },
  { name: 'More providers', group: 'Revenue' },
]

export function isExternalConnector(t: string): t is ExternalConnectorType {
  return Boolean(CONNECTORS[t as ConnectorType]?.form)
}

/** Display name for any connector type string; unknown types fall back to "Webhook". */
export function connectorName(type: string): string {
  return CONNECTORS[type as ConnectorType]?.name ?? 'Webhook'
}

/** Confirmation shown once a connector's setup flow finishes. */
export function connectedMessage(type: string): string {
  return type === 'generic-webhook'
    ? 'Webhook ready — send your first update to switch it on.'
    : `${connectorName(type)} connected. Your first data arrives on the next sync.`
}
