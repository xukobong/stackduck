import labels from './metric-labels.json'
import { CHANNEL_META, displayTarget } from './alertChannels'
import type { AlertRule, ConnectorStatus } from '../types'

/**
 * Plain-language presentation layer (docs/PLAIN_LANGUAGE_AUDIT.md).
 * Technical enum names stay in storage/API; every rendered string goes
 * through these helpers so a non-developer never meets an enum.
 */

/** user_metrics → Users, error_metrics → Errors, … */
export function metricFamilyLabel(metricType: string): string {
  switch (metricType) {
    case 'user_metrics':
      return 'Users'
    case 'error_metrics':
      return 'Errors'
    case 'revenue_metrics':
      return 'Revenue'
    case 'uptime_metrics':
      return 'Uptime'
    default:
      return 'Custom'
  }
}

/** signups → Signups, error_count → Error count, … (fallback: title-case). */
export function humanKeyLabel(key: string): string {
  const known = labels.metrics as Record<string, string>
  if (known[key]) return known[key]
  return key
    .split('_')
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : w))
    .join(' ')
}

/** Connector status → dot class suffix + plain headline (single source). */
export function connectorStatus(status: ConnectorStatus): { dot: string; headline: string } {
  switch (status) {
    case 'connected':
      return { dot: 'status-green', headline: 'Receiving updates' }
    case 'error':
      return { dot: 'status-red', headline: 'Having trouble connecting' }
    case 'pending':
      return { dot: 'status-gray', headline: 'Waiting for first data' }
  }
}

/** Portfolio home status → plain screen-reader label. */
export function homeStatusLabel(status: string): string {
  switch (status) {
    case 'red':
      return 'needs attention'
    case 'amber':
      return 'a connector needs attention'
    case 'gray':
      return 'waiting for data'
    default:
      return 'healthy'
  }
}

function formatWindow(minutes: number): string {
  if (minutes >= 60) {
    const h = Math.floor(minutes / 60)
    const m = minutes % 60
    return m ? `${h}h ${m}m` : `${h}h`
  }
  return `${minutes}m`
}

/** Alert rule → full plain sentence (rule list now, feed later). */
export function describeRule(rule: Pick<AlertRule, 'key' | 'condition' | 'threshold' | 'windowMinutes' | 'channel' | 'channelTarget'>): string {
  const what = humanKeyLabel(rule.key)
  const over = `over ${formatWindow(rule.windowMinutes)}`
  const where = rule.channel === 'email' ? `email ${rule.channelTarget}`
    : rule.channel === 'webhook' ? displayTarget(rule.channel, rule.channelTarget)
    : `${CHANNEL_META[rule.channel].label} ${displayTarget(rule.channel, rule.channelTarget)}`
  return `Tell me when ${what.toLowerCase()} goes ${rule.condition} ${rule.threshold} ${over} → ${where}`
}
