import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Pencil } from 'lucide-react'
import ActionMenu from '../ActionMenu'
import type { Project } from '../../types'

/** Production → Production, paused → Paused. Enum values stay internal. */
function titleCase(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s
}

/** Name (click to rename), status badges, links, and the project actions menu. */
export default function ProjectHeader(props: {
  project: Project
  onRename: (name: string) => Promise<void>
  onStatus: (status: Project['status']) => void
  onRemove: () => void
}) {
  const p = props.project
  const archived = p.status === 'archived'
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)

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

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4">
      <div className="min-w-0 [overflow-wrap:anywhere]">
        <Link to="/portfolio" className="mb-3 inline-flex items-center gap-1.5 font-inter text-sm text-ink-muted hover:text-ink"><ArrowLeft size={15} aria-hidden="true" />Portfolio</Link>
        {editing ? (
          <div className="flex flex-wrap items-center gap-2">
            <input className="input min-w-0 w-full max-w-xs !text-xl font-semibold sm:!text-2xl" value={draft} autoFocus aria-label="Project name"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void save(); if (e.key === 'Escape') setEditing(false) }} />
            <button className="btn-primary px-3 py-1 text-sm" disabled={saving || !draft.trim()} onClick={() => void save()}>{saving ? 'Saving…' : 'Save'}</button>
            <button className="btn-ghost px-3 py-1 text-sm" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <h1 className="min-w-0 [overflow-wrap:anywhere] font-display text-3xl font-semibold text-ink sm:text-4xl">{p.name}</h1>
            <button className="icon-button" title="Rename project" aria-label="Rename project" onClick={() => { setDraft(p.name); setEditing(true) }}>
              <Pencil size={15} aria-hidden="true" />
            </button>
          </div>
        )}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {p.environment && <span className="badge">{titleCase(p.environment)}</span>}
          <span className={p.status === 'paused' ? 'badge badge-highlight' : 'badge'}>{titleCase(p.status)}</span>
        </div>
        {p.description && <p className="mt-3 max-w-2xl text-sm text-ink-secondary">{p.description}</p>}
        {p.repoUrl && <a href={p.repoUrl} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1.5 truncate text-sm text-link-emphasis hover:underline">{p.repoUrl}<ArrowRight size={14} aria-hidden="true" /></a>}
      </div>
      <ActionMenu label="Project actions" actions={[
        ...(archived ? [] : [{ label: p.status === 'paused' ? 'Resume project' : 'Pause project', onSelect: () => props.onStatus(p.status === 'paused' ? 'active' : 'paused') }]),
        { label: archived ? 'Restore project' : 'Archive project', onSelect: () => props.onStatus(archived ? 'active' : 'archived') },
        { label: 'Remove project…', destructive: true, onSelect: props.onRemove },
      ]} />
    </div>
  )
}
