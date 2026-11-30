import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ConnectorSetup from './ConnectorSetup'
import { renderWithRouter } from '../../test/render'

const stub = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../test/apiStub').createApiStub> }))
vi.mock('../../lib/api', async (actual) => {
  const { createApiStub } = await import('../../test/apiStub')
  stub.current = createApiStub()
  return { ...(await actual<typeof import('../../lib/api')>()), api: stub.current.api }
})
const api = () => stub.current!

describe('ConnectorSetup', () => {
  beforeEach(() => api().reset())

  it('keeps the form open and explains when the provider check fails', async () => {
    api().resolve({ healthCheck: { ok: false, detail: 'Token lacks project:read.' } })
    const onSaved = vi.fn(); const onConnected = vi.fn()
    renderWithRouter(<ConnectorSetup projectId="p1" type="sentry" onSaved={onSaved} onConnected={onConnected} onCancel={() => {}} />)
    await userEvent.type(screen.getByLabelText(/Organization/i), 'acme')
    await userEvent.type(screen.getByLabelText(/^Project/i), 'web')
    await userEvent.type(screen.getByLabelText(/Sentry auth token/), 'tok')
    await userEvent.click(screen.getByRole('button', { name: /Connect/ }))
    expect(await screen.findByText('Saved, but the connection check failed: Token lacks project:read.')).toBeTruthy()
    expect(onSaved).toHaveBeenCalled()
    expect(onConnected).not.toHaveBeenCalled()
  })

  it('shows the webhook secret once, with the snippet, and finishes on Done', async () => {
    api().resolve({ ingestUrl: 'https://api/v1/ingest/c1', signingSecret: 'whsec_123', snippet: { node: 'stackduck.signup()', curl: '' } })
    const onConnected = vi.fn()
    renderWithRouter(<ConnectorSetup projectId="p1" type="generic-webhook" onConnected={onConnected} onCancel={() => {}} />)
    await userEvent.click(screen.getByRole('button', { name: 'Generate address and secret' }))
    expect(await screen.findByText('whsec_123')).toBeTruthy()
    expect(screen.getByText('stackduck.signup()')).toBeTruthy()
    expect(api().calls[0][0]).toBe('/v1/projects/p1/connectors/generic-webhook')
    await userEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(onConnected).toHaveBeenCalledWith('generic-webhook')
  })

  it('rejects a Firebase file that isn’t JSON without calling the API', async () => {
    renderWithRouter(<ConnectorSetup projectId="p1" type="firebase" onConnected={() => {}} onCancel={() => {}} />)
    await userEvent.type(screen.getByLabelText('Service-account JSON'), 'not json')
    await userEvent.click(screen.getByRole('button', { name: 'Connect and check' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/not valid JSON/)
    expect(api().calls).toHaveLength(0)
  })
})
