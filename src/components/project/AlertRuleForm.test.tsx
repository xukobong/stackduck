import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import AlertRuleForm from './AlertRuleForm'
import { ApiError } from '../../lib/api'

const stub = vi.hoisted(() => ({ current: null as null | ReturnType<typeof import('../../test/apiStub').createApiStub> }))
vi.mock('../../lib/api', async (actual) => {
  const { createApiStub } = await import('../../test/apiStub')
  stub.current = createApiStub()
  return { ...(await actual<typeof import('../../lib/api')>()), api: stub.current.api }
})
const api = () => stub.current!
const plan = vi.hoisted(() => ({ current: null as null | { alertChannels: string[] } }))
vi.mock('../../lib/plan', () => ({ usePlan: () => plan.current }))

const keys = [{ metricType: 'error_metrics' as const, key: 'error_rate' }]
const setup = (props: Partial<Parameters<typeof AlertRuleForm>[0]> = {}) => {
  const onSaved = vi.fn()
  render(<AlertRuleForm projectId="p1" keys={keys} editing={null} channels={{ telegram: false, telegramBot: null }} onSaved={onSaved} onCancel={() => {}} {...props} />)
  return { onSaved }
}

describe('AlertRuleForm', () => {
  beforeEach(() => { api().reset(); plan.current = null })

  it('marks Slack as Pro on Free and blocks saving a Slack rule', async () => {
    plan.current = { alertChannels: ['email'] }
    render(<MemoryRouter><AlertRuleForm projectId="p1" keys={keys} editing={{ id: 'r1', metricType: 'error_metrics', key: 'error_rate', condition: 'above', threshold: 1, windowMinutes: 15, channel: 'slack', channelTarget: 'https://hooks.slack.com/services/T/B/X', status: 'active', cooldownMinutes: 60 } as never} channels={{ telegram: false, telegramBot: null }} onSaved={() => {}} onCancel={() => {}} /></MemoryRouter>)
    expect((screen.getByRole('option', { name: 'Discord (Pro)' }) as HTMLOptionElement).disabled).toBe(true)
    expect(screen.getByText(/alerts are part of Pro/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Save changes' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('saves a rule with a fractional threshold to a Slack channel', async () => {
    api().resolve({ rule: { id: 'r1' } })
    const { onSaved } = setup()
    await userEvent.selectOptions(screen.getByLabelText('Metric'), 'error_metrics/error_rate')
    await userEvent.type(screen.getByLabelText('Threshold'), '0.5')
    await userEvent.selectOptions(screen.getByLabelText('Send to'), 'slack')
    await userEvent.type(screen.getByLabelText('Slack webhook URL'), 'https://hooks.slack.com/services/T/B/X')
    await userEvent.click(screen.getByRole('button', { name: 'Save rule' }))
    expect(api().calls[0][0]).toBe('/v1/projects/p1/alerts')
    expect(api().calls[0][1]?.method).toBe('POST')
    expect(api().body(0)).toMatchObject({ metricType: 'error_metrics', key: 'error_rate', threshold: 0.5, channel: 'slack' })
    expect(onSaved).toHaveBeenCalledWith({ id: 'r1' }, true)
  })

  it('shows the server’s explanation when a destination is rejected', async () => {
    api().reject(new ApiError(400, 'invalid_argument', 'That isn’t a Slack incoming-webhook URL.'))
    setup()
    await userEvent.selectOptions(screen.getByLabelText('Metric'), 'error_metrics/error_rate')
    await userEvent.type(screen.getByLabelText('Threshold'), '5')
    await userEvent.type(screen.getByLabelText('Email address'), 'me@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Save rule' }))
    expect((await screen.findByRole('alert')).textContent).toBe('That isn’t a Slack incoming-webhook URL.')
  })

  it('sends a test to the destination before saving', async () => {
    api().resolve({ ok: true })
    setup()
    await userEvent.type(screen.getByLabelText('Email address'), 'me@example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Send a test' }))
    expect(api().calls[0][0]).toBe('/v1/projects/p1/alerts/test')
    expect(api().body(0)).toEqual({ channel: 'email', channelTarget: 'me@example.com' })
    expect((await screen.findByRole('status')).textContent).toMatch(/Test sent to Email/)
  })

  it('offers Telegram only when the server has a bot', () => {
    setup()
    expect(screen.queryByRole('option', { name: 'Telegram' })).toBeNull()
  })

  it('prefills when editing and PATCHes the existing rule', async () => {
    api().resolve({ rule: { id: 'r9' } })
    const editing = { id: 'r9', metricType: 'error_metrics', key: 'error_rate', condition: 'below', threshold: 2, windowMinutes: 30, channel: 'email', channelTarget: 'a@b.co', status: 'active' } as never
    const { onSaved } = setup({ editing })
    expect((screen.getByLabelText('Threshold') as HTMLInputElement).value).toBe('2')
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(api().calls[0][0]).toBe('/v1/projects/p1/alerts/r9')
    expect(onSaved).toHaveBeenCalledWith({ id: 'r9' }, false)
  })
})
