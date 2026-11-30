import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { Sparkline, TrendDelta, deltaTone } from './Sparkline'
import type { MetricTrend } from '../lib/contracts'

const trend = (deltaPct: number | null, polarity: MetricTrend['polarity'] = 'higher_is_better'): MetricTrend =>
  ({ metricType: 'user_metrics', key: 'signups', spark: [1, 2], deltaPct, polarity, anomaly: null })

describe('Sparkline', () => {
  it('colours by whether the change is good news, ignoring small moves', () => {
    expect(deltaTone(25, 'higher_is_better')).toBe('good')
    expect(deltaTone(25, 'higher_is_worse')).toBe('bad')
    expect(deltaTone(-25, 'higher_is_worse')).toBe('good')
    expect(deltaTone(6, 'higher_is_better')).toBe('neutral')
    expect(deltaTone(null, 'higher_is_better')).toBe('neutral')
  })

  it('draws nothing with fewer than two samples and breaks the line at gaps', () => {
    const { container, rerender } = render(<Sparkline values={[null, 4]} />)
    expect(container.querySelector('svg')).toBeNull()
    rerender(<Sparkline values={[1, 2, null, 3, 4]} />)
    expect(container.querySelectorAll('polyline')).toHaveLength(2)
  })

  it('announces the weekly change in words for screen readers', () => {
    render(<TrendDelta trend={trend(-24.5)} />)
    expect(screen.getByText('down 25% from last week')).toBeTruthy()
  })

  it('labels a metric without a previous week as new', () => {
    render(<TrendDelta trend={trend(null)} />)
    expect(screen.getByText('New')).toBeTruthy()
  })
})
