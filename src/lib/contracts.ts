import type { ConnectorInstance, MetricType, Project } from '../types'

export interface ProjectListEntry {
  project: Project
  connectorStatuses: Array<'connected' | 'error' | 'pending'>
  keyMetrics: Array<{ metricType: MetricType; key: string; value: number; at: string; currency?: string | null }>
  homeStatus: 'green' | 'gray' | 'amber' | 'red'
  /** Sparkline + weekly change for each key metric (same order as keyMetrics, may be shorter). */
  trends?: MetricTrend[]
  /** Unusual moves detected against each metric's own history. */
  anomalies?: MetricAnomaly[]
  /** Last 30 UTC days, oldest first: data arrived, an alert was breaching, or nothing arrived. */
  history?: DayState[]
  /** Past the plan's project count: visible, but no longer refreshing. */
  outsidePlan?: boolean
}

export type DayState = 'ok' | 'alert' | 'none'

export type Polarity = 'higher_is_better' | 'higher_is_worse'

export interface MetricTrend {
  metricType: MetricType
  key: string
  /** Last 14 daily values, oldest first; null = no sample that day. */
  spark: Array<number | null>
  /** Last 7 days vs the 7 before, in percent. Null without a baseline. */
  deltaPct: number | null
  polarity: Polarity
  anomaly: Omit<MetricAnomaly, 'metricType' | 'key'> | null
}

export interface MetricAnomaly {
  metricType: MetricType
  key: string
  kind: 'spike' | 'drop' | 'silent'
  date: string
  value: number | null
  baseline: number
  pct: number | null
  bad: boolean
}

export type DigestSeverity = 'critical' | 'warning' | 'good' | 'info'

export interface Digest {
  period: 'daily' | 'weekly'
  generatedAt: string
  headline: string
  items: Array<{ projectId: string; projectName: string; severity: DigestSeverity; text: string }>
  steady: string[]
  unmonitored: string[]
  counts: { projects: number; needsAttention: number }
}

export interface CreatedProject {
  project: Project
}

export interface FirebaseConnectResult {
  connector: ConnectorInstance
  healthCheck: { ok: boolean; detail: string }
}

export interface WebhookConnectResult {
  connector: ConnectorInstance
  ingestUrl: string
  signingSecret: string
  snippet: { node: string; curl: string }
}

export interface StripeConnectResult {
  connector: ConnectorInstance
  healthCheck: { ok: boolean; detail: string }
  /** Register this URL in the Stripe dashboard (Developers → Webhooks) for instant events. */
  stripeEndpoint: string
}

export interface SupabaseConnectResult {
  connector: ConnectorInstance
  healthCheck: { ok: boolean; detail: string }
}
