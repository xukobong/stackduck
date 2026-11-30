import { describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ProjectsTable, { HistoryStrip } from './ProjectsTable'
import { pickFocus } from './FocusChart'
import { renderWithRouter } from '../../test/render'
import type { ProjectListEntry } from '../../lib/contracts'

const base: ProjectListEntry = {
  project: { id: 'p1', name: 'Tabmeet', status: 'active', stackTags: ['react'] } as ProjectListEntry['project'],
  connectorStatuses: ['connected'],
  keyMetrics: [{ metricType: 'user_metrics', key: 'signups', value: 2, at: new Date().toISOString() }],
  homeStatus: 'green',
  trends: [{ metricType: 'user_metrics', key: 'signups', spark: [40, 41, 39, 3], deltaPct: -24.5, polarity: 'higher_is_better', anomaly: null }],
  anomalies: [{ metricType: 'user_metrics', key: 'signups', kind: 'drop', date: '2026-11-29', value: 3, baseline: 40, pct: -92.5, bad: true }],
  history: [...Array(28).fill('ok'), 'alert', 'ok'],
}

describe('ProjectsTable', () => {
  it('flags the unusual change instead of calling the project healthy', () => {
    renderWithRouter(<ProjectsTable entries={[base]} onRemove={() => {}} />)
    expect(screen.getByText('unusual change')).toBeTruthy()
    expect(screen.getByText('Signups −93%')).toBeTruthy()
    expect(screen.getByText(/Signups dropped 93% vs usual/)).toBeTruthy()
    expect(screen.getByText('down 25% from last week')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tabmeet' }).getAttribute('href')).toBe('/projects/p1')
  })

  it('shows stack tags and the metric under its column', () => {
    renderWithRouter(<ProjectsTable entries={[{ ...base, anomalies: [] }]} onRemove={() => {}} />)
    expect(screen.getByText('healthy')).toBeTruthy()
    expect(screen.getByText('react')).toBeTruthy()
    expect(screen.getAllByText('Users').length).toBeGreaterThan(0)
    expect(screen.getByText('2')).toBeTruthy()
  })

  it('keeps Remove behind the actions menu', async () => {
    const onRemove = vi.fn()
    renderWithRouter(<ProjectsTable entries={[base]} onRemove={onRemove} />)
    expect(screen.queryByRole('menuitem', { name: /Remove/ })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Actions for Tabmeet' }))
    await userEvent.click(screen.getByRole('menuitem', { name: /Remove project/ }))
    expect(onRemove).toHaveBeenCalledWith(base)
  })

  it('invites a connection when no source is set up', () => {
    renderWithRouter(<ProjectsTable entries={[{ ...base, connectorStatuses: [], keyMetrics: [], trends: [], anomalies: [], history: Array(30).fill('none') }]} onRemove={() => {}} />)
    expect(screen.getByText('Not connected')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Connect a source' }).getAttribute('href')).toBe('/projects/p1?tab=sources')
  })
})

describe('HistoryStrip', () => {
  it('describes the 30 days in words', () => {
    renderWithRouter(<HistoryStrip days={base.history!} />)
    expect(screen.getByText('30 of 30 days with data, alerts on 1 day')).toBeTruthy()
  })
})

describe('pickFocus', () => {
  it('charts the most urgent unusual move that has a trend line', () => {
    const quiet: ProjectListEntry = { ...base, project: { ...base.project, id: 'p2', name: 'Atlas' }, anomalies: [] }
    const focus = pickFocus([quiet, base])
    expect(focus?.entry.project.name).toBe('Tabmeet')
    expect(focus?.anomaly?.key).toBe('signups')
  })

  it('falls back to a plain trend, and to nothing without data', () => {
    expect(pickFocus([{ ...base, anomalies: [] }])?.anomaly).toBeNull()
    expect(pickFocus([{ ...base, trends: [], anomalies: [] }])).toBeNull()
  })
})
