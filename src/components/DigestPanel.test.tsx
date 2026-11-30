import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import DigestPanel from './DigestPanel'
import { renderWithRouter } from '../test/render'
import type { Digest } from '../lib/contracts'

const stub = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../test/apiStub').createApiStub> }))
vi.mock('../lib/api', async (actual) => {
  const { createApiStub } = await import('../test/apiStub')
  stub.current = createApiStub()
  return { ...(await actual<typeof import('../lib/api')>()), api: stub.current.api }
})
const api = () => stub.current!

const digest = (over: Partial<Digest> = {}): Digest => ({
  period: 'daily', generatedAt: '', headline: '1 of 3 projects needs a look.',
  items: [
    { projectId: 'a', projectName: 'Tabmeet', severity: 'critical', text: 'Signups dropped 93% vs usual.' },
    { projectId: 'b', projectName: 'Swaptrick', severity: 'good', text: 'Revenue up 70% week over week.' },
  ],
  steady: ['Lendloop'], unmonitored: ['Studydeck'], counts: { projects: 4, needsAttention: 1 },
  ...over,
})

describe('DigestPanel', () => {
  beforeEach(() => api().reset())

  it('shows the headline, each finding linked to its project, and the quiet ones', async () => {
    api().resolve({ digest: digest() })
    renderWithRouter(<DigestPanel />)
    expect(await screen.findByRole('heading', { name: '1 of 3 projects needs a look.' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Tabmeet' }).getAttribute('href')).toBe('/projects/a')
    expect(screen.getByText('Needs action:')).toBeTruthy()
    expect(screen.getByText(/Steady: Lendloop\./)).toBeTruthy()
    expect(api().calls[0][0]).toBe('/v1/digest?period=daily')
  })

  it('stays out of the way when nothing is monitored yet', async () => {
    api().resolve({ digest: digest({ items: [], steady: [], unmonitored: ['A'], counts: { projects: 1, needsAttention: 0 } }) })
    const { container } = renderWithRouter(<DigestPanel />)
    await waitFor(() => expect(api().calls.length).toBeGreaterThan(0))
    expect(container.querySelector('section')).toBeNull()
  })

  it('folds long lists behind “Show more”', async () => {
    const items = Array.from({ length: 8 }, (_, i) => ({ projectId: `p${i}`, projectName: `P${i}`, severity: 'warning' as const, text: `Finding ${i}` }))
    api().resolve({ digest: digest({ items }) })
    renderWithRouter(<DigestPanel />)
    await screen.findByText(/Finding 0/)
    expect(screen.queryByText(/Finding 7/)).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Show 3 more' }))
    expect(screen.getByText(/Finding 7/)).toBeTruthy()
  })

  it('renders nothing (and no error) if the digest can’t load', async () => {
    api().reject(new Error('offline'))
    const { container } = renderWithRouter(<DigestPanel />)
    await waitFor(() => expect(api().calls.length).toBeGreaterThan(0))
    expect(container.textContent).toBe('')
  })
})
