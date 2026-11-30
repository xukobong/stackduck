import { useEffect, useState } from 'react'
import { ArrowRight, Sparkles } from 'lucide-react'
import { COMING_SOON, CONNECTORS, CONNECTOR_ORDER, type ConnectorGroup, type ConnectorType } from '../lib/connectors'
import { api } from '../lib/api'

export interface ConnectorSuggestion { type: ConnectableType; reason: string }

/** Suggestions for a project (repo files, dependencies, tags). Empty while loading or on error. */
export function useConnectorSuggestions(projectId: string | null | undefined, refreshKey?: unknown): ConnectorSuggestion[] {
  const [items, setItems] = useState<ConnectorSuggestion[]>([])
  useEffect(() => {
    if (!projectId) return
    let cancelled = false
    api<{ suggestions: ConnectorSuggestion[] }>(`/v1/projects/${projectId}/suggestions`)
      .then((r) => { if (!cancelled) setItems(r.suggestions) })
      .catch(() => { if (!cancelled) setItems([]) })
    return () => { cancelled = true }
  }, [projectId, refreshKey])
  return items
}

export type ConnectableType = ConnectorType

/** Compact connector chooser shared by project setup and project details. */
export default function ConnectorPicker(props: {
  connectedTypes: string[]
  failedTypes?: string[]
  onSelect: (type: ConnectableType) => void
  suggestions?: ConnectorSuggestion[]
}) {
  const reasonFor = (type?: ConnectableType) => props.suggestions?.find((s) => s.type === type)?.reason
  const rank = (type?: ConnectableType) => {
    const i = props.suggestions?.findIndex((s) => s.type === type) ?? -1
    return i < 0 ? Number.MAX_SAFE_INTEGER : i
  }
  // Suggested sources first (in suggestion order); the rest keep catalog order.
  const available = CONNECTOR_ORDER.map((type, i) => ({ item: CONNECTORS[type], i }))
    .sort((a, b) => rank(a.item.type) - rank(b.item.type) || a.i - b.i)
    .map(({ item }) => item)
  const comingSoon = [...new Set(COMING_SOON.map((c) => c.group))]
    .map((group: ConnectorGroup) => ({ title: group, items: COMING_SOON.filter((c) => c.group === group) }))
  const suggestedCount = available.filter((item) => reasonFor(item.type) && !props.connectedTypes.includes(item.type)).length

  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <div>
          <h3 className="font-inter text-sm font-semibold text-ink">Available now</h3>
          <p className="mt-0.5 font-inter text-xs text-ink-muted">{suggestedCount ? `We found ${suggestedCount} that likely fit this project — they’re first.` : 'Choose a source to connect to this project.'}</p>
        </div>
        <span className="font-inter text-xs text-ink-muted">{available.length} connectors</span>
      </div>
      <ul className="grid gap-2 sm:grid-cols-2">
        {available.map((item) => {
          const connected = props.connectedTypes.includes(item.type)
          const retry = Boolean(props.failedTypes?.includes(item.type))
          const Icon = item.icon
          return (
            <li key={item.type}>
              <button
                type="button"
                disabled={connected && !retry}
                onClick={() => props.onSelect(item.type)}
                className="glass flex min-h-[76px] w-full items-center gap-3 rounded-lg border border-line px-3 py-3 text-left transition-colors hover:border-line-strong hover:bg-inset disabled:cursor-default"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-inset text-ink-muted">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-inter text-sm font-semibold text-ink">{item.name}</span>
                  <span className="mt-0.5 block font-inter text-xs text-ink-muted">{item.blurb}</span>
                  {reasonFor(item.type) && !connected && <span className="mt-1 flex items-center gap-1 font-inter text-xs font-medium text-good"><Sparkles size={12} aria-hidden="true" />Suggested · {reasonFor(item.type)}</span>}
                </span>
                {connected && !retry ? <span className="badge badge-success shrink-0">Connected</span> : retry ? <span className="shrink-0 text-xs font-medium text-ink">Reconnect</span> : <ArrowRight size={16} className="shrink-0 text-ink-muted" aria-hidden="true" />}
              </button>
            </li>
          )
        })}
      </ul>
      <details className="glass mt-3 rounded-lg border border-line px-3 py-2.5">
        <summary className="cursor-pointer list-none font-inter text-sm font-medium text-ink-muted marker:hidden">
          <span className="flex items-center justify-between">Coming soon <span className="text-xs">{comingSoon.reduce((sum, group) => sum + group.items.length, 0)} integrations</span></span>
        </summary>
        <div className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-2">
          {comingSoon.map((group) => (
            <div key={group.title}>
              <p className="font-inter text-xs font-semibold uppercase text-ink-muted">{group.title}</p>
              <ul className="mt-1 space-y-1">
                {group.items.map((item) => <li key={item.name} className="flex items-center justify-between gap-2 font-inter text-sm text-ink-secondary"><span>{item.name}</span><span className="text-xs text-ink-muted">Soon</span></li>)}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}
