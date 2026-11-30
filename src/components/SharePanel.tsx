import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Globe } from 'lucide-react'
import CopyButton from './CopyButton'
import { api, ApiError } from '../lib/api'
import { humanKeyLabel } from '../lib/format'
import { usePlan } from '../lib/plan'

/**
 * Public status page controls. The page itself is free (with a "Made with
 * Stackduck" badge); showing metrics publicly is Pro.
 */
export default function SharePanel(props: {
  projectId: string
  publicSlug?: string | null
  publicMetrics?: string[]
  publicHideBadge?: boolean
  keys: Array<{ metricType: string; key: string }>
  onChange: (next: { publicSlug: string | null; publicMetrics: string[]; publicHideBadge: boolean }) => void
}) {
  const plan = usePlan()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<string[]>(props.publicMetrics ?? [])
  const url = props.publicSlug ? `${window.location.origin}/s/${props.publicSlug}` : null
  const canShowMetrics = plan?.publicMetrics ?? false
  const dirty = selected.join() !== (props.publicMetrics ?? []).join()

  async function save(enabled: boolean, metrics = selected, hideBadge = props.publicHideBadge ?? false) {
    setBusy(true)
    setError(null)
    try {
      const r = await api<{ publicSlug: string | null; publicMetrics: string[]; publicHideBadge: boolean }>(`/v1/projects/${props.projectId}/share`, {
        method: 'PUT',
        body: JSON.stringify({ enabled, metrics: enabled ? metrics : [], hideBadge: enabled ? hideBadge : false }),
      })
      setSelected(r.publicMetrics)
      props.onChange(r)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t update the public page. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card" aria-labelledby="share-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="share-heading" className="flex items-center gap-2 font-inter text-lg font-semibold"><Globe size={18} aria-hidden="true" />Public status page</h2>
          <p className="mt-1 text-sm text-ink-muted">
            A page anyone can open — no sign-in. It shows whether the project is up, a 30-day uptime strip, and any
            metrics you choose. Connector details, alert rules, and errors stay private.
          </p>
        </div>
        <button className={url ? 'btn-ghost' : 'btn-primary'} disabled={busy} onClick={() => void save(!url)}>
          {busy ? 'Saving…' : url ? 'Turn off' : 'Create public page'}
        </button>
      </div>
      {url && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-inset p-3">
          <a href={url} target="_blank" rel="noreferrer" className="text-link min-w-0 break-all font-mono text-xs">{url}</a>
          <CopyButton value={url} label="Copy link" />
        </div>
      )}
      {url && props.keys.length > 0 && (
        <fieldset className="mt-4">
          <legend className="text-sm font-semibold">Metrics to show publicly</legend>
          {!canShowMetrics && plan && (
            <p className="mt-1 text-xs text-ink-muted">Showing metrics (signups, revenue…) and removing the Stackduck badge are part of <Link to="/pricing" className="text-link">Pro</Link>.</p>
          )}
          <div className="mt-2 flex flex-wrap gap-2">
            {props.keys.map((k) => {
              const id = `${k.metricType}/${k.key}`
              const on = selected.includes(id)
              return (
                <label key={id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${on ? 'border-ink' : 'border-line'} ${canShowMetrics ? '' : 'cursor-not-allowed opacity-60'}`}>
                  <input type="checkbox" disabled={!canShowMetrics || busy || (!on && selected.length >= 6)} checked={on}
                    onChange={() => setSelected((s) => (on ? s.filter((x) => x !== id) : [...s, id]))} />
                  {humanKeyLabel(k.key)}
                </label>
              )
            })}
          </div>
          {canShowMetrics && dirty && <button className="btn-primary mt-3" disabled={busy} onClick={() => void save(true)}>Save metrics</button>}
        </fieldset>
      )}
      {url && (
        <label className={`mt-4 flex items-center gap-2 text-sm ${plan?.hideBadge ? '' : 'opacity-60'}`}>
          <input type="checkbox" disabled={!plan?.hideBadge || busy} checked={props.publicHideBadge ?? false} onChange={(e) => void save(true, selected, e.target.checked)} />
          Hide the “Made with Stackduck” badge{!plan?.hideBadge && plan ? ' (Pro)' : ''}
        </label>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-bad">{error}</p>}
    </section>
  )
}
