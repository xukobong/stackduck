import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight } from '../components/icons'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import ConfirmDialog from '../components/ConfirmDialog'
import ProjectOverview, { type MetricKey } from '../components/ProjectOverview'
import Toast, { useToast } from '../components/Toast'
import ProjectHeader from '../components/project/ProjectHeader'
import ProjectSummary from '../components/project/ProjectSummary'
import DetailsTab from '../components/project/DetailsTab'
import SourcesTab, { connectorActivity } from '../components/project/SourcesTab'
import AlertsTab from '../components/project/AlertsTab'
import { api, ApiError, loadErrorMessage } from '../lib/api'
import { connectorName } from '../lib/connectors'
import { usePortfolio } from '../lib/portfolio'
import type { ProjectListEntry } from '../lib/contracts'
import type { AlertRule, ConnectorInstance, Project } from '../types'

const TABS = [['overview', 'Overview'], ['sources', 'Data sources'], ['alerts', 'Alerts'], ['details', 'Details']] as const
type Tab = (typeof TABS)[number][0]

function TabBar({ active, onSelect, counts }: { active: Tab; onSelect: (tab: Tab) => void; counts: Partial<Record<Tab, { text: string; alert?: boolean }>> }) {
  return (
    <div role="tablist" aria-label="Project sections" className="workspace-tabs">
      {TABS.map(([id, label], index) => (
        <button key={id} id={`tab-${id}`} role="tab" aria-selected={active === id} aria-controls={active === id ? `panel-${id}` : undefined} tabIndex={active === id ? 0 : -1}
          onClick={() => onSelect(id)}
          onKeyDown={(event) => {
            const last = TABS.length - 1
            const next = event.key === 'ArrowRight' ? (index + 1) % TABS.length : event.key === 'ArrowLeft' ? (index + last) % TABS.length
              : event.key === 'Home' ? 0 : event.key === 'End' ? last : undefined
            if (next === undefined) return
            event.preventDefault()
            onSelect(TABS[next][0])
            document.getElementById(`tab-${TABS[next][0]}`)?.focus()
          }}>{label}{counts[id] && <span className={`ml-1.5 font-mono text-xs ${counts[id]!.alert ? 'text-bad' : 'text-ink-muted'}`}>{counts[id]!.text}</span>}</button>
      ))}
    </div>
  )
}

/** Each source's health and when it last delivered, under the charts. */
function SourcesList({ connectors, onSources }: { connectors: ConnectorInstance[]; onSources: () => void }) {
  if (!connectors.length) return null
  const tone = (c: ConnectorInstance) => (c.status === 'connected' ? 'green' : c.status === 'error' ? 'amber' : 'gray')
  return (
    <section aria-labelledby="sources-heading" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="sources-heading" className="text-base font-medium">Sources</h2>
        <button className="text-link inline-flex items-center gap-1 text-sm" onClick={onSources}>Manage<ArrowRight size={13} aria-hidden="true" /></button>
      </div>
      <ul className="overflow-hidden rounded-2xl border border-line bg-surface">
        {connectors.map((c) => {
          const activity = connectorActivity(c)
          return (
            <li key={c.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 border-b border-line px-5 py-3.5 text-sm last:border-b-0 sm:flex sm:gap-x-4">
              <span className={`status-dot status-${tone(c)} shrink-0`} aria-hidden="true" />
              <span className="min-w-0 font-medium sm:flex-1">{connectorName(c.type)}<span className="sr-only">: {c.status}</span></span>
              <span className={`col-start-2 text-xs ${c.status === 'error' ? 'text-ink-secondary' : 'text-ink-muted'}`}>{c.status === 'error' ? (c.lastError || 'Not reporting') : activity ?? (c.status === 'pending' ? 'Waiting for first sync' : 'Connected')}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-6 pt-8" aria-label="Loading project" aria-busy="true">
      <div className="skeleton h-4 w-24" /><div className="skeleton h-10 w-1/2" /><div className="skeleton h-12 w-full max-w-md" />
      <div className="card"><div className="skeleton h-4 w-24" /><div className="skeleton mt-3 h-8 w-32" /><div className="mt-6 grid grid-cols-3 gap-4 border-t border-line pt-5">{[0, 1, 2].map((i) => <div key={i}><div className="skeleton h-3 w-20" /><div className="skeleton mt-2 h-5 w-full" /></div>)}</div></div>
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map((i) => <div className="card" key={i}><div className="skeleton h-4 w-32" /><div className="skeleton mt-5 h-9 w-24" /><div className="skeleton mt-5 h-[200px] w-full" /></div>)}</div>
    </div>
  )
}

/** One project: shared data loading, the header, and one component per tab. */
export default function ProjectDetail() {
  const { projectId } = useParams()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const requested = searchParams.get('tab')
  const activeTab: Tab = TABS.some(([id]) => id === requested) ? (requested as Tab) : 'overview'
  const selectTab = (tab: Tab) => setSearchParams(tab === 'overview' ? {} : { tab }, { replace: true })

  const [entry, setEntry] = useState<ProjectListEntry | null>(null)
  const [connectors, setConnectors] = useState<ConnectorInstance[] | null>(null)
  const [rules, setRules] = useState<AlertRule[] | null>(null)
  const [keys, setKeys] = useState<MetricKey[]>([])
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<{ busy: boolean; error: string | null } | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const portfolio = usePortfolio()
  const toast = useToast()
  const loadVersion = useRef(0)

  // A connector set up on the "new project" screen announces itself here,
  // once the page has loaded (the toast isn't rendered over the skeleton).
  const { show: showToast } = toast
  const loaded = entry !== null
  useEffect(() => {
    if (!loaded) return
    const pending = sessionStorage.getItem('stackduck:just-connected')
    if (pending) {
      sessionStorage.removeItem('stackduck:just-connected')
      showToast(pending)
    }
  }, [loaded, showToast])

  const load = useCallback(async () => {
    if (!projectId) return
    const version = ++loadVersion.current
    setError(null)
    try {
      const [detail, conns, rulesRes, keysRes] = await Promise.all([
        api<ProjectListEntry>(`/v1/projects/${projectId}`),
        api<{ connectors: ConnectorInstance[] }>(`/v1/projects/${projectId}/connectors`),
        api<{ rules: AlertRule[] }>(`/v1/projects/${projectId}/alerts`),
        api<{ keys: MetricKey[] }>(`/v1/projects/${projectId}/metrics/metric-keys`),
      ])
      if (version !== loadVersion.current) return
      setEntry(detail)
      setConnectors(conns.connectors)
      setRules(rulesRes.rules)
      setKeys(keysRes.keys)
    } catch (e) {
      if (version !== loadVersion.current) return
      setError(e instanceof ApiError && e.status === 404 ? 'not-found' : loadErrorMessage('this project', e))
    }
  }, [projectId])

  useEffect(() => {
    setEntry(null)
    setConnectors(null)
    setRules(null)
    setKeys([])
    setRemoving(null)
    void load()
    return () => { loadVersion.current++ }
  }, [load])

  const mergeProject = (next: Partial<Project>) => setEntry((e) => (e ? { ...e, project: { ...e.project, ...next } } : e))

  async function patchProject(body: Record<string, unknown>) {
    const res = await api<{ project: Project }>(`/v1/projects/${projectId}`, { method: 'PATCH', body: JSON.stringify(body) })
    mergeProject(res.project)
    // Name and status show in the sidebar too.
    if ('name' in body || 'status' in body) portfolio.reload()
  }

  async function refresh() {
    await load()
    setRefreshKey((k) => k + 1)
  }

  function setStatus(status: Project['status']) {
    void patchProject({ status }).then(load).catch(() => toast.show('Couldn’t update project status. Try again.'))
  }

  async function removeProject() {
    setRemoving({ busy: true, error: null })
    try {
      await api(`/v1/projects/${projectId}?forever=true`, { method: 'DELETE' })
      navigate('/portfolio')
    } catch (cause) {
      setRemoving({ busy: false, error: loadErrorMessage('this project for removal', cause) })
    }
  }

  if (error === 'not-found') {
    return (
      <div className="utility-panel">
        <h1 className="workspace-title">Project not found</h1>
        <Link to="/portfolio" className="btn-ghost mt-5"><ArrowLeft size={14} className="mr-1 inline" aria-hidden="true" />Back to Today</Link>
      </div>
    )
  }
  if (error) {
    return (
      <div className="card mt-8 text-center">
        <h1 className="workspace-title">Couldn’t load this project</h1>
        <p role="alert" className="mt-3 text-sm text-coral-emphasis">{error}</p>
        <button className="btn-primary mt-4" onClick={() => void load()}>Try again</button>
      </div>
    )
  }
  if (!entry) return <LoadingSkeleton />

  const p = entry.project
  const panel = (id: Tab) => ({ id: `panel-${id}`, role: 'tabpanel' as const, 'aria-labelledby': `tab-${id}`, tabIndex: 0 })

  const firing = (rules ?? []).filter((r) => r.status === 'active' && r.triggeredAt).length
  const failingSources = (connectors ?? []).filter((c) => c.status === 'error').length
  const counts: Partial<Record<Tab, { text: string; alert?: boolean }>> = {
    sources: connectors?.length ? { text: failingSources ? `${failingSources} failing` : String(connectors.length), alert: failingSources > 0 } : undefined,
    alerts: firing ? { text: `${firing} firing`, alert: true } : rules?.length ? { text: String(rules.length) } : undefined,
  }

  return (
    <div className="flex flex-col gap-6">
      <ProjectHeader entry={entry} onStatus={setStatus} onRemove={() => setRemoving({ busy: false, error: null })}
        onRename={async (name) => { await patchProject({ name }) }} onRefresh={refresh} />

      {p.status === 'archived' && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-5 py-3.5">
          <p className="flex items-center gap-3 text-sm"><span className="status-dot status-amber shrink-0" aria-hidden="true" />Archived. New data is paused, and nothing is lost.</p>
          <button className="btn-ghost px-3 py-1.5 text-sm" onClick={() => setStatus('active')}>Restore to active</button>
        </div>
      )}

      <TabBar active={activeTab} onSelect={selectTab} counts={counts} />

      {activeTab === 'overview' && (
        <div {...panel('overview')} className="flex flex-col gap-8">
          <ProjectSummary entry={entry} connectors={connectors ?? []} rules={rules ?? []} onSources={() => selectTab('sources')} onAlerts={() => selectTab('alerts')} />
          <ProjectOverview entry={entry} connectors={connectors ?? []} keys={keys} refreshKey={refreshKey} onSources={() => selectTab('sources')} />
          <SourcesList connectors={connectors ?? []} onSources={() => selectTab('sources')} />
        </div>
      )}
      {activeTab === 'sources' && (
        <div {...panel('sources')}>
          <SourcesTab project={p} connectors={connectors} keys={keys} onReload={load} onToast={toast.show} />
        </div>
      )}
      {activeTab === 'alerts' && (
        <div {...panel('alerts')}>
          <AlertsTab projectId={p.id} rules={rules} setRules={setRules} keys={keys} onGoToSources={() => selectTab('sources')} />
        </div>
      )}
      {activeTab === 'details' && (
        <div {...panel('details')}>
          <DetailsTab project={p} keys={keys} onPatch={patchProject} onShareChange={mergeProject} />
        </div>
      )}

      {removing && (
        <ConfirmDialog title="Remove project?" body="This permanently removes the project, its data sources, metrics, and alert rules."
          confirmWord={p.name} confirmLabel="Remove forever" busy={removing.busy} error={removing.error}
          onConfirm={() => void removeProject()} onCancel={() => setRemoving(null)} />
      )}
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  )
}
