import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ExternalLink, GitBranch, Pencil, RefreshCw } from '../icons'
import ActionMenu from '../ActionMenu'
import type { ProjectListEntry } from '../../lib/contracts'
import { projectHealth } from '../../lib/insights'
import { freshness } from '../../lib/metricPresentation'
import { lastSampleAt } from '../../lib/portfolio'
import type { Project } from '../../types'

/** Production → Production, paused → Paused. Enum values stay internal. */
function titleCase(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

/** Host name for a link chip: "github.com/acme/app" → "github.com". */
function host(url: string): string {
  try { return new URL(url).host.replace(/^www\./, '') } catch { return url }
}

/**
 * Breadcrumb, name (click the pencil to rename), one status line, and the
 * project's actions. Everything a glance needs, nothing that repeats below.
 */
export default function ProjectHeader(props: {
  entry: ProjectListEntry
  onRename: (name: string) => Promise<void>
  onStatus: (status: Project['status']) => void
  onRemove: () => void
  onRefresh: () => Promise<void>
}) {
  const p = props.entry.project
  const archived = p.status === 'archived'
  const health = projectHealth(props.entry)
  const at = lastSampleAt(props.entry)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [refreshing, setRefreshing] = useState(false)

  async function save() {
    const next = draft.trim()
    if (!next || next === p.name) { setEditing(false); return }
    setSaving(true)
    try {
      await props.onRename(next)
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  async function refresh() {
    setRefreshing(true)
    try { await props.onRefresh() } finally { setRefreshing(false) }
  }

  const actions = (
      <>
      <button className="btn-ghost px-3" aria-label="Refresh project" disabled={refreshing} onClick={() => void refresh()}>
        <RefreshCw size={15} aria-hidden="true" className={refreshing ? 'animate-spin motion-reduce:animate-none' : ''} /><span className="hidden sm:inline">{refreshing ? 'Refreshing…' : 'Refresh'}</span>
      </button>
      <ActionMenu label="Project actions" actions={[
        ...(archived ? [] : [{ label: p.status === 'paused' ? 'Resume project' : 'Pause project', onSelect: () => props.onStatus(p.status === 'paused' ? 'active' : 'paused') }]),
        { label: archived ? 'Restore project' : 'Archive project', onSelect: () => props.onStatus(archived ? 'active' : 'archived') },
        { label: 'Remove project…', destructive: true, onSelect: props.onRemove },
      ]} />
    </>
  )

  const meta = [p.environment ? titleCase(p.environment) : null, p.status !== 'active' ? titleCase(p.status) : null, ...(p.stackTags ?? [])].filter(Boolean)

  return (
    <header className="flex flex-col gap-4 pt-8">
      <div className="flex items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1 text-sm text-ink-muted">
          <Link to="/portfolio" className="rounded hover:text-ink">Today</Link>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page" className="min-w-0 truncate text-ink-secondary">{p.name}</span>
        </nav>
        {/* On phones the actions ride up here so the name gets the full width. */}
        <div className="flex shrink-0 items-center gap-2 sm:hidden">{actions}</div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 [overflow-wrap:break-word]">
          {editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <input className="input w-full min-w-0 max-w-sm !text-xl font-medium" value={draft} autoFocus aria-label="Project name"
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(false) }} />
              <button className="btn-primary px-3 py-1 text-sm" disabled={saving || !draft.trim()} onClick={() => void save()}>{saving ? 'Saving…' : 'Save'}</button>
              <button className="btn-ghost px-3 py-1 text-sm" onClick={() => setEditing(false)}>Cancel</button>
            </div>
          ) : (
            <div className="group flex items-center gap-2">
              <h1 className="min-w-0 text-[2.125rem] font-bold sm:text-[2.5rem] leading-none tracking-[-0.05em] text-ink">{p.name}</h1>
              <button className="icon-button opacity-60 transition-opacity group-hover:opacity-100 focus-visible:opacity-100" title="Rename project" aria-label="Rename project" onClick={() => { setDraft(p.name); setEditing(true) }}>
                <Pencil size={14} aria-hidden="true" />
              </button>
            </div>
          )}
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-secondary">
            <span className="inline-flex items-center gap-2"><span className={`status-dot status-${health.tone}`} aria-hidden="true" /><span className="first-letter:uppercase">{health.label}</span></span>
            <span className="font-mono text-xs text-ink-muted" title={at ? new Date(at).toLocaleString() : undefined}>{at ? `last data ${freshness(at).toLowerCase()}` : 'no data yet'}</span>
            {meta.length > 0 && <span className="text-ink-muted">{meta.join(' · ')}</span>}
          </p>
          {p.description && <p className="mt-2 max-w-2xl text-sm text-ink-secondary">{p.description}</p>}
          {(p.repoUrl || p.liveUrl) && (
            <p className="mt-3 flex flex-wrap gap-2">
              {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"><ExternalLink size={13} aria-hidden="true" />{host(p.liveUrl)}</a>}
              {p.repoUrl && <a href={p.repoUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink"><GitBranch size={13} aria-hidden="true" />{host(p.repoUrl)}</a>}
            </p>
          )}
        </div>
        <div className="hidden items-center gap-2 sm:flex">{actions}</div>
      </div>
    </header>
  )
}
