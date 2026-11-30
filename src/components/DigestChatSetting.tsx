import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../lib/api'
import { CHANNEL_META } from '../lib/alertChannels'
import { usePlan } from '../lib/plan'

type ChatChannel = 'slack' | 'discord' | 'telegram'
export interface DigestChat { channel: ChatChannel; target: string }

/** Pro: post the digest to Slack, Discord, or Telegram as well as email. */
export default function DigestChatSetting({ value, onChange }: { value: DigestChat | null; onChange: (v: DigestChat | null) => void }) {
  const plan = usePlan()
  const [channel, setChannel] = useState<ChatChannel>(value?.channel ?? 'slack')
  const [target, setTarget] = useState(value?.target ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const meta = CHANNEL_META[channel]

  async function save() {
    setBusy(true)
    setMsg(null)
    try {
      const r = await api<{ digestChat: DigestChat }>('/v1/digest/chat', { method: 'PUT', body: JSON.stringify({ channel, target: target.trim() }) })
      onChange(r.digestChat)
      setMsg({ ok: true, text: `Saved — we just posted today’s digest to ${meta.label} so you can see it.` })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Couldn’t save. Try again.' })
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    try {
      await api('/v1/digest/chat', { method: 'DELETE' })
      onChange(null)
      setTarget('')
      setMsg({ ok: true, text: 'Chat delivery turned off. Email continues as set above.' })
    } finally {
      setBusy(false)
    }
  }

  if (plan && !plan.chatDigest) {
    return <p className="mt-4 border-t border-line pt-4 text-sm text-ink-muted">Want it in Slack, Discord, or Telegram too? That’s part of <Link to="/pricing" className="text-link">Pro</Link>.</p>
  }
  return (
    <div className="mt-4 border-t border-line pt-4">
      <p className="text-sm font-medium">Also post it to chat</p>
      <div className="mt-2 grid gap-3 sm:grid-cols-[10rem_1fr]">
        <select className="input" aria-label="Chat app" value={channel} onChange={(e) => setChannel(e.target.value as ChatChannel)}>
          <option value="slack">Slack</option>
          <option value="discord">Discord</option>
          <option value="telegram">Telegram</option>
        </select>
        <input className="input" aria-label={meta.targetLabel} placeholder={meta.placeholder} value={target} onChange={(e) => setTarget(e.target.value)} />
      </div>
      <p className="mt-1 text-xs text-ink-muted">{meta.hint}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-ghost" disabled={busy || !target.trim()} onClick={() => void save()}>{busy ? 'Posting…' : value ? 'Update and send a test' : 'Save and send a test'}</button>
        {value && <button type="button" className="text-link text-sm" disabled={busy} onClick={() => void remove()}>Stop posting to {CHANNEL_META[value.channel].label}</button>}
        {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-good' : 'text-bad'}`}>{msg.text}</p>}
      </div>
    </div>
  )
}
