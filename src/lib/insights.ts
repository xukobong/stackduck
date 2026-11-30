import type { MetricAnomaly, ProjectListEntry } from './contracts'
import { homeStatusLabel, humanKeyLabel } from './format'
import { monitoringHealth } from './metricPresentation'

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 })

/** Same wording as the digest email (backend/src/insights/digest.ts). */
export function anomalyText(a: Pick<MetricAnomaly, 'key' | 'kind' | 'pct' | 'value' | 'baseline'>): string {
  const label = humanKeyLabel(a.key)
  if (a.kind === 'silent') return `${label} stopped reporting (usually ~${nf.format(a.baseline)}/day)`
  const p = Math.abs(a.pct ?? 0)
  return `${label} ${a.kind === 'spike' ? 'jumped' : 'dropped'} ${p >= 10 ? Math.round(p) : p}% vs usual (${nf.format(a.value ?? 0)}, typically ~${nf.format(a.baseline)})`
}

/** Bad-news anomalies first, then good news. */
export function rankedAnomalies(entry: Pick<ProjectListEntry, 'anomalies'>): MetricAnomaly[] {
  return [...(entry.anomalies ?? [])].sort((a, b) => Number(b.bad) - Number(a.bad))
}

/**
 * Attention score for sorting the portfolio: firing alerts, then failing
 * sources, then unusual bad moves, then everything healthy, then projects
 * with nothing connected.
 */
export function attentionRank(entry: ProjectListEntry): number {
  if (entry.homeStatus === 'red') return 0
  if (entry.homeStatus === 'amber') return 1
  if ((entry.anomalies ?? []).some((a) => a.bad)) return 2
  if (!entry.connectorStatuses.length) return 4
  return 3
}

export function needsAttention(entry: ProjectListEntry): boolean {
  return attentionRank(entry) <= 2
}

/**
 * Status pill for a project: connector/alert health first, but a healthy
 * project whose numbers just went sideways is not shown as "healthy".
 */
export function projectHealth(entry: ProjectListEntry): { tone: 'green' | 'gray' | 'amber' | 'red'; label: string } {
  const health = monitoringHealth(entry)
  if (!entry.connectorStatuses.length) return { tone: 'gray', label: 'Not connected' }
  if (health === 'green' && (entry.anomalies ?? []).some((a) => a.bad)) return { tone: 'amber', label: 'unusual change' }
  return { tone: health, label: homeStatusLabel(health) }
}
