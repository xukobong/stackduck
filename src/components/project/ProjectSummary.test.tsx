import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ProjectSummary from './ProjectSummary'
import { renderWithRouter } from '../../test/render'
import type { ProjectListEntry } from '../../lib/contracts'
import type { AlertRule, ConnectorInstance } from '../../types'

const entry: ProjectListEntry = {
  project: { id: 'p1', name: 'Ledgerline', status: 'active' } as ProjectListEntry['project'],
  connectorStatuses: ['connected', 'error'],
  keyMetrics: [],
  homeStatus: 'red',
  anomalies: [{ metricType: 'error_metrics', key: 'error_events_24h', kind: 'spike', date: '2026-11-30', value: 212, baseline: 50, pct: 324, bad: true }],
  history: [...Array(29).fill('ok'), 'alert'],
}
const connectors = [
  { id: 'c1', type: 'sentry', status: 'connected', capabilities: [] },
  { id: 'c2', type: 'supabase', status: 'error', capabilities: [], lastError: 'The service key was rotated.' },
] as unknown as ConnectorInstance[]
const rules = [
  { id: 'r1', key: 'error_events_24h', condition: 'above', threshold: 100, status: 'active', triggeredAt: '2026-11-30T10:00:00Z' },
  { id: 'r2', key: 'revenue', condition: 'below', threshold: 5, status: 'active', triggeredAt: null },
] as unknown as AlertRule[]

describe('ProjectSummary', () => {
  it('lists what needs attention, each with the way to fix it', async () => {
    const onSources = vi.fn()
    const onAlerts = vi.fn()
    renderWithRouter(<ProjectSummary entry={entry} connectors={connectors} rules={rules} onSources={onSources} onAlerts={onAlerts} />)
    expect(screen.getByText('1 firing')).toBeTruthy()
    expect(screen.getByText('2 active')).toBeTruthy()
    expect(screen.getByText(/Alert firing: .* is above 100\./)).toBeTruthy()
    expect(screen.getByText(/isn’t reporting: The service key was rotated\./)).toBeTruthy()
    expect(screen.getByText(/jumped 324% vs usual/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Fix source' }))
    expect(onSources).toHaveBeenCalledOnce()
  })

  it('stays quiet when nothing is wrong', () => {
    renderWithRouter(<ProjectSummary entry={{ ...entry, anomalies: [] }} connectors={[connectors[0]]} rules={[rules[1]]} onSources={() => {}} onAlerts={() => {}} />)
    expect(screen.queryByRole('list', { name: 'Needs attention' })).toBeNull()
  })
})
