import { describe, expect, it } from 'vitest'
import { DEFAULT_LIMITS, comparisonRows } from './billing'

describe('pricing comparison', () => {
  it('describes each plan from its limits', () => {
    const rows = Object.fromEntries(comparisonRows(DEFAULT_LIMITS, { monthly: 9.99, yearly: 107.89 }).map((r) => [r.label, r]))
    expect(rows['Projects']).toMatchObject({ free: 'Up to 3', pro: 'Unlimited' })
    expect(rows['Alerts']).toMatchObject({ free: 'Email', pro: 'Email, Slack, Discord, Telegram, webhook' })
    expect(rows['Data refresh']).toMatchObject({ free: 'Hourly', pro: 'Every 5 minutes' })
    expect(rows['History']).toMatchObject({ free: '30 days', pro: '1 year' })
    expect(rows['“What changed” digest'].free).toBe('Weekly, by email')
    expect(rows['Price'].pro).toBe('$9.99/mo or $107.89/yr')
    expect(rows['Public status page'].pro).toBe('Your metrics shown, no badge')
  })

  it('follows the server when limits change', () => {
    const limits = { ...DEFAULT_LIMITS, free: { ...DEFAULT_LIMITS.free, pollMinutes: 15, historyDays: 730 } }
    const rows = Object.fromEntries(comparisonRows(limits, { monthly: 1, yearly: 10 }).map((r) => [r.label, r]))
    expect(rows['Data refresh'].free).toBe('Every 15 minutes')
    expect(rows['History'].free).toBe('2 years')
  })
})
