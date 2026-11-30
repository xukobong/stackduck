import EditableField from './EditableField'
import SharePanel from '../SharePanel'
import { timeAgo } from '../../lib/time'
import type { Project } from '../../types'

/** Catalog fields (click to edit) and the public status page controls. */
export default function DetailsTab(props: {
  project: Project
  keys: Array<{ metricType: string; key: string }>
  onPatch: (body: Record<string, unknown>) => Promise<void>
  onShareChange: (next: Partial<Project>) => void
}) {
  const p = props.project
  const patch = props.onPatch
  const saved = timeAgo(p.updatedAt)
  return (
    <div className="flex flex-col gap-4">
      <section className="card" aria-labelledby="details-heading">
        <h2 id="details-heading" className="font-inter text-lg font-semibold text-ink">Project details</h2>
        <dl className="mt-3 grid gap-4 sm:grid-cols-2">
          <EditableField label="Name" value={p.name} onSave={(v) => patch({ name: v })} />
          <EditableField label="Description" value={p.description ?? ''} multiline onSave={(v) => patch({ description: v || null })} />
          <EditableField label="Stack tags (comma-separated)" value={(p.stackTags ?? []).join(', ')}
            onSave={(v) => patch({ stackTags: v.split(',').map((t) => t.trim()).filter(Boolean) })} />
          <EditableField label="Environment" value={p.environment ?? ''} placeholder="+ add (production, staging, or development)"
            onSave={(v) => patch({ environment: v || null })} />
          <EditableField label="Repo URL" value={p.repoUrl ?? ''} onSave={(v) => patch({ repoUrl: v || null })} />
          <EditableField label="Live URL" value={p.liveUrl ?? ''} onSave={(v) => patch({ liveUrl: v || null })} />
          <div className="sm:col-span-2">
            <EditableField label="Notes" value={p.notes ?? ''} multiline onSave={(v) => patch({ notes: v || null })} />
          </div>
        </dl>
        <p className="mt-3 text-xs text-ink-muted">{saved ? `Saved ${saved}` : 'Not saved yet'}</p>
      </section>
      <SharePanel projectId={p.id} publicSlug={p.publicSlug} publicMetrics={p.publicMetrics} publicHideBadge={p.publicHideBadge}
        keys={props.keys} onChange={props.onShareChange} />
    </div>
  )
}
