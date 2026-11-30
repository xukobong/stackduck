import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ShieldCheck } from 'lucide-react'
import CopyButton from '../CopyButton'

export type SupabaseConnectBody =
  | { url: string; anonKey: string; statsToken: string }
  | { url: string; serviceKey: string }

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * The setup SQL for least-privilege mode. Only the token's SHA-256 is written
 * into the function, so reading the function definition reveals nothing usable.
 * Kept in step with SupabaseConnector.statsRpc (backend).
 */
export function statsSql(tokenHash: string): string {
  return `-- Stackduck: read-only user counts. Returns three numbers, nothing else.
create or replace function public.stackduck_user_stats(token text, since timestamptz)
returns json
language plpgsql
security definer
set search_path = ''
as $$
begin
  if encode(sha256(convert_to(coalesce(token, ''), 'UTF8')), 'hex') <> '${tokenHash}' then
    raise exception 'invalid stackduck token' using errcode = '42501';
  end if;
  return json_build_object(
    'total_users', (select count(*) from auth.users),
    'signups', (select count(*) from auth.users where created_at > since),
    'active_users', (select count(*) from auth.users where last_sign_in_at > now() - interval '30 days')
  );
end;
$$;
revoke all on function public.stackduck_user_stats(text, timestamptz) from public;
grant execute on function public.stackduck_user_stats(text, timestamptz) to anon;`
}

/**
 * Supabase setup with two modes. Least privilege is the default: Stackduck
 * holds the public anon key and a token that can only read three counts.
 * The service_role path stays for people who prefer it.
 */
export default function SupabaseConnectForm(props: {
  busy: boolean
  error: string | null
  onSubmit: (body: SupabaseConnectBody) => void
  onCancel: () => void
  cancelLabel?: string
}) {
  const [mode, setMode] = useState<'stats' | 'service'>('stats')
  const [url, setUrl] = useState('')
  const [anonKey, setAnonKey] = useState('')
  const [serviceKey, setServiceKey] = useState('')
  const [token] = useState(randomToken)
  const [sql, setSql] = useState('')
  useEffect(() => { void sha256Hex(token).then((h) => setSql(statsSql(h))) }, [token])

  const ready = url.trim() && (mode === 'stats' ? anonKey.trim() : serviceKey.trim())
  const submit = () => props.onSubmit(mode === 'stats'
    ? { url: url.trim(), anonKey: anonKey.trim(), statsToken: token }
    : { url: url.trim(), serviceKey: serviceKey.trim() })

  return (
    <div className="flex flex-col gap-4">
      <div role="radiogroup" aria-label="How Stackduck reads your users" className="grid gap-2 sm:grid-cols-2">
        {([
          ['stats', 'Read-only counts (recommended)', 'Run one SQL snippet. Stackduck can only read three numbers.'],
          ['service', 'service_role key', 'Quicker, but the key has full access to your database.'],
        ] as const).map(([value, title, blurb]) => (
          <button key={value} type="button" role="radio" aria-checked={mode === value} onClick={() => setMode(value)}
            className={`rounded-lg border p-3 text-left transition-colors ${mode === value ? 'border-ink bg-surface' : 'border-line hover:border-line-strong'}`}>
            <span className="flex items-center gap-1.5 text-sm font-semibold">{value === 'stats' && <ShieldCheck size={15} aria-hidden="true" className="text-good" />}{title}</span>
            <span className="mt-1 block text-xs text-ink-muted">{blurb}</span>
          </button>
        ))}
      </div>

      {mode === 'stats' ? (
        <>
          <div>
            <p className="text-sm font-medium">1. Run this in Supabase → SQL Editor</p>
            <p className="mt-1 text-xs text-ink-muted">
              It adds a function that returns total, new, and 30-day active user counts — no emails, no rows, no write access.
              It only answers to a token generated on this page, so run this exact snippet — reloading makes a new one.
            </p>
            <pre className="mt-2 max-h-56 overflow-auto rounded-lg bg-inkwell-navy p-3 text-[11px] leading-relaxed text-paper-white">{sql || 'Generating…'}</pre>
            {sql && <CopyButton value={sql} label="Copy SQL" className="mt-2" />}
          </div>
          <p className="text-sm font-medium">2. Paste your project URL and anon key</p>
        </>
      ) : (
        <div className="rounded-lg bg-butter-yellow p-3 text-sm font-medium text-inkwell-navy">
          The <strong>service_role</strong> secret is a master key for your database. Stackduck encrypts it,
          but read-only counts are safer if you can run one SQL snippet. If this key was ever committed anywhere,
          reset it in Supabase first.
        </div>
      )}

      <label className="flex flex-col gap-1 text-sm font-medium">
        Project URL *
        <input className="input font-mono text-xs" type="url" autoComplete="off" placeholder="https://xyzcompany.supabase.co" value={url} onChange={(e) => setUrl(e.target.value)} />
      </label>
      {mode === 'stats' ? (
        <label className="flex flex-col gap-1 text-sm font-medium">
          anon (publishable) key *
          <input className="input font-mono text-xs" type="text" autoComplete="off" spellCheck={false} placeholder="eyJ… or sb_publishable_…" value={anonKey} onChange={(e) => setAnonKey(e.target.value)} />
          <span className="text-xs font-normal text-ink-muted">Project Settings → API. This key is already public in your frontend.</span>
        </label>
      ) : (
        <label className="flex flex-col gap-1 text-sm font-medium">
          service_role secret *
          <input className="input font-mono text-xs" type="password" autoComplete="off" placeholder="eyJ…" value={serviceKey} onChange={(e) => setServiceKey(e.target.value)} />
        </label>
      )}
      {props.error && <p role="alert" className="text-sm text-coral-emphasis">{props.error}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={props.busy || !ready || (mode === 'stats' && !sql)} onClick={submit}>
          {props.busy ? 'Checking…' : 'Connect + run health check'}
        </button>
        <button className="btn-ghost" onClick={props.onCancel}>{props.cancelLabel ?? 'Cancel'}</button>
        <Link to="/docs/connect/supabase" className="text-link text-sm">Where do I find these? <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" /></Link>
      </div>
    </div>
  )
}
