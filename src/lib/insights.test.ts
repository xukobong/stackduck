import { describe, expect, it } from 'vitest'
import type { ProjectListEntry } from './contracts'
import { anomalyText, attentionRank, needsAttention, projectHealth, rankedAnomalies, usualBand } from './insights'

const entry = (over: Partial<ProjectListEntry> = {}): ProjectListEntry => ({
  project: { id: 'p', name: 'P', status: 'active' } as ProjectListEntry['project'],
  connectorStatuses: ['connected'],
  keyMetrics: [{ metricType: 'user_metrics', key: 'signups', value: 1, at: new Date().toISOString() }],
  homeStatus: 'green',
  ...over,
})
const drop = { metricType: 'user_metrics' as const, key: 'signups', kind: 'drop' as const, date: '2026-11-29', value: 3, baseline: 40, pct: -92.5, bad: true }

describe('insights helpers', () => {
  it('phrases unusual changes the way the digest does', () => {
    expect(anomalyText(drop)).toBe('Signups dropped 93% vs usual (3, typically ~40)')
    expect(anomalyText({ ...drop, kind: 'silent', value: null, pct: null })).toBe('Signups stopped reporting (usually ~40/day)')
  })

  it('ranks alerts, failing sources, bad anomalies, healthy, then unconnected', () => {
    expect(attentionRank(entry({ homeStatus: 'red' }))).toBe(0)
    expect(attentionRank(entry({ homeStatus: 'amber' }))).toBe(1)
    expect(attentionRank(entry({ anomalies: [drop] }))).toBe(2)
    expect(attentionRank(entry())).toBe(3)
    expect(attentionRank(entry({ connectorStatuses: [] }))).toBe(4)
    expect(needsAttention(entry({ anomalies: [{ ...drop, bad: false }] }))).toBe(false)
  })

  it('never calls a project with collapsing numbers "healthy"', () => {
    expect(projectHealth(entry({ anomalies: [drop] }))).toEqual({ tone: 'amber', label: 'unusual change' })
    expect(projectHealth(entry())).toEqual({ tone: 'green', label: 'healthy' })
    expect(projectHealth(entry({ connectorStatuses: [] })).label).toBe('Not connected')
  })

  it('puts bad news before good news', () => {
    expect(rankedAnomalies(entry({ anomalies: [{ ...drop, bad: false, key: 'mrr' }, drop] }))[0].key).toBe('signups')
  })
})

describe('usualBand', () => {
  it('needs a week of history', () => {
    expect(usualBand([1, 2, 3])).toBeNull()
  })
  it('centres on the median and is at least 30% wide each side', () => {
    const band = usualBand([50, 48, 52, 49, 51, 50, 47, 53, null, 50])!
    expect(band.base).toBe(50)
    expect(band.lo).toBeCloseTo(35)
    expect(band.hi).toBeCloseTo(65)
  })
  it('uses the server baseline when given', () => {
    expect(usualBand([10, 10, 10, 10, 10, 10, 10], 20)!.base).toBe(20)
  })
})
