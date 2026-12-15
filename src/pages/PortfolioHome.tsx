import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, Plus, Search, Upload } from '../components/icons'
import { api, ApiError, loadErrorMessage } from '../lib/api'
import { lastSampleAt, usePortfolio } from '../lib/portfolio'
import ProjectsTable from '../components/portfolio/ProjectsTable'
import FocusChart, { pickFocus } from '../components/portfolio/FocusChart'
import { useAuthUser } from '../lib/useAuthUser'
import ActionMenu from '../components/ActionMenu'
import {
  authForImport,
  consumeImportPrompt,
  importSelected,
  listImportCandidates,
  type ImportItem,
  type OAuthKind,
} from '../lib/oauth'
import ImportPicker from '../components/ImportPicker'
import ConfirmDialog from '../components/ConfirmDialog'
import Toast, { useToast } from '../components/Toast'
import DigestPanel from '../components/DigestPanel'
import { attentionRank, needsAttention, projectHealth } from '../lib/insights'
import { freshness } from '../lib/metricPresentation'
import { loadUserPrefs, type UserPrefs } from '../lib/prefs'
import type { ProjectListEntry } from '../lib/contracts'

/** One checklist row: done check or step number, title, blurb, optional action. */
function OnboardingStep(props: {
  done: boolean
  title: string
  blurb: string
  action?: { to: string; label: string }
}) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden="true"
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-inter text-sm font-semibold transition-colors duration-150 ${
          props.done ? 'bg-mint-pulse text-inkwell-navy' : 'bg-inset text-ink-muted'
        }`}
      >
        {props.done ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : ''}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`font-inter text-sm font-medium ${props.done ? 'text-ink-muted line-through' : ''}`}>
          {props.title}
          {props.done && <span className="sr-only"> (done)</span>}
        </p>
        {!props.done && <p className="font-inter text-xs text-ink-muted">{props.blurb}</p>}
      </div>
      {props.action && !props.done && (
        <Link to={props.action.to} className="btn-primary shrink-0 px-3 py-1.5 text-sm">
          {props.action.label}
        </Link>
      )}
    </li>
  )
}

/**
 * Portfolio Home View (per spec): card grid, status color logic, search/filter,
 * empty state. No inline card actions — click through to detail.
 */
type View = 'all' | 'attention' | 'healthy' | 'unconnected' | 'archived'

const VIEWS: Array<{ id: View; label: string; match: (e: ProjectListEntry) => boolean }> = [
  { id: 'all', label: 'All', match: (e) => e.project.status !== 'archived' },
  { id: 'attention', label: 'Needs you', match: (e) => e.project.status !== 'archived' && needsAttention(e) },
  { id: 'healthy', label: 'Healthy', match: (e) => e.project.status !== 'archived' && projectHealth(e).tone === 'green' && !needsAttention(e) },
  { id: 'unconnected', label: 'Not connected', match: (e) => e.project.status !== 'archived' && e.connectorStatuses.length === 0 },
  { id: 'archived', label: 'Archived', match: (e) => e.project.status === 'archived' },
]

/** A greeting for the visitor's own time of day. */
function greeting(hour = new Date().getHours()) {
  return hour < 5 ? 'Still up' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
}

/**
 * Today: what changed since yesterday, the one chart worth a look, and every
 * project in a table sorted by what needs you.
 */
export default function PortfolioHome() {
  const { entries, error, reload, setEntries } = usePortfolio()
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>('all')
  const [attempt, setAttempt] = useState(0)
  const [sort, setSort] = useState<UserPrefs['portfolioSort']>('attention')
  useEffect(() => { void loadUserPrefs().then((p) => setSort(p.portfolioSort)) }, [])
  const [onboardingGone, setOnboardingGone] = useState(false)
  // Removal is permanent (project + its connectors, metrics, alert rules), so
  // it goes through a typed confirmation prompt rather than a bare click.
  const [removeTarget, setRemoveTarget] = useState<ProjectListEntry | null>(null)
  const [removeBusy, setRemoveBusy] = useState(false)
  const [removeError, setRemoveError] = useState<string | null>(null)
  const toast = useToast(5000)
  const flashNotice = toast.show

  async function confirmRemoval() {
    if (!removeTarget) return
    const { id, name } = removeTarget.project
    setRemoveBusy(true)
    setRemoveError(null)
    try {
      await api<{ ok: boolean }>(`/v1/projects/${id}?forever=true`, { method: 'DELETE' })
      setEntries((prev) => (prev ? prev.filter((e) => e.project.id !== id) : prev))
      setRemoveTarget(null)
      flashNotice(`“${name}” was removed, along with its data sources, metrics, and alert rules.`)
    } catch (e) {
      setRemoveError(loadErrorMessage(`“${name}” for removal`, e))
    } finally {
      setRemoveBusy(false)
    }
  }
  const [picker, setPicker] = useState<{
    kind: OAuthKind
    items: ImportItem[]
    loading: boolean
    error: string | null
  } | null>(null)

  const openImporter = useCallback(async (kind: OAuthKind) => {
    setPicker({ kind, items: [], loading: true, error: null })
    try {
      // Stored provider token → list through the backend proxy. No token (or
      // an expired one) → bounce to the provider's import-time OAuth dance.
      const { items } = await listImportCandidates(kind)
      setPicker({ kind, items, loading: false, error: null })
    } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      if (code === 'no_integration' || code === 'integration_expired' || code === 'unauthenticated') {
        await authForImport(kind) // full-page redirect; picker reopens on return
        return
      }
      setPicker({
        kind,
        items: [],
        loading: false,
        error:
          kind === 'google'
            ? 'Couldn’t load anything to import. Google may not have enabled this level of access for Stackduck yet (verification is pending) — importing can wait.'
            : 'Couldn’t load anything to import. Check the connection and try again.',
      })
    }
  }, [])

  const refreshPicker = useCallback(() => {
    if (picker) void openImporter(picker.kind)
  }, [picker, openImporter])

  const [searchParams, setSearchParams] = useSearchParams()

  // Return leg of the import OAuth dance (?import=github|google), plus the
  // auto-prompt flagged after a social sign-in captured a fresh token.
  useEffect(() => {
    const param = searchParams.get('import')
    const denied = searchParams.get('error')
    if (denied) {
      setSearchParams({}, { replace: true })
      flashNotice('That provider connection didn’t complete — try importing again.')
      return
    }
    if (param === 'github' || param === 'google') {
      setSearchParams({}, { replace: true })
      void openImporter(param)
      return
    }
    const kind = consumeImportPrompt()
    if (kind) void openImporter(kind)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openImporter])

  const counts = useMemo(() => Object.fromEntries(VIEWS.map((v) => [v.id, entries?.filter(v.match).length ?? 0])) as Record<View, number>, [entries])

  const filtered = useMemo(() => {
    if (!entries) return []
    const match = VIEWS.find((v) => v.id === view)!.match
    const q = query.trim().toLowerCase()
    const list = entries.filter((e) => {
      if (!match(e)) return false
      if (!q) return true
      const tags = (e.project.stackTags ?? []).join(' ').toLowerCase()
      return e.project.name.toLowerCase().includes(q) || tags.includes(q)
    })
    // Server order is most-recently-updated; re-sort for the other modes.
    if (sort === 'name') list.sort((a, b) => a.project.name.localeCompare(b.project.name))
    else if (sort === 'attention') list.sort((a, b) => attentionRank(a) - attentionRank(b) || a.project.name.localeCompare(b.project.name))
    return list
  }, [entries, query, view, sort])

  const focus = useMemo(() => (entries ? pickFocus(entries) : null), [entries])
  const live = entries?.filter((e) => e.project.status !== 'archived') ?? []
  const reporting = live.filter((e) => e.keyMetrics.length > 0).length
  const newest = live.map(lastSampleAt).filter(Boolean).sort().slice(-1)[0]
  const today = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })

  function refresh() {
    reload()
    setAttempt((a) => a + 1)
  }

  // Guided first run: shown until all three steps are done (or dismissed).
  // Returning users with live projects never see it.
  const sessionUser = useAuthUser()
  const onboarding = useMemo(() => {
    if (!entries || onboardingGone) return null
    const uid = sessionUser?.id ?? 'anon'
    if (typeof localStorage !== 'undefined' && localStorage.getItem(`stackduck:onboarding-dismissed:${uid}`)) return null
    const hasProject = entries.length > 0
    const hasConnector = entries.some((e) => e.connectorStatuses.length > 0)
    const hasMetric = entries.some((e) => e.keyMetrics.length > 0)
    if (hasProject && hasConnector && hasMetric) return null
    const firstOpen = entries.find((e) => e.connectorStatuses.length === 0) ?? entries[0]
    return { hasProject, hasConnector, hasMetric, firstOpen }
  }, [entries, onboardingGone])

  function dismissOnboarding() {
    const uid = sessionUser?.id ?? 'anon'
    try {
      localStorage.setItem(`stackduck:onboarding-dismissed:${uid}`, '1')
    } catch {
      // Private mode — dismissal just lasts this visit.
    }
    setOnboardingGone(true)
  }

  return (
    <div className="pt-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="mb-2 font-mono text-xs text-ink-muted">{greeting()}</p>
          <h1 className="text-[2.5rem] font-bold leading-none tracking-[-0.05em] text-ink">Today</h1>
          <p className="mt-1 font-mono text-xs text-ink-muted">
            {today}
            {entries && live.length > 0 && <> · {newest ? `last data ${freshness(newest).toLowerCase()}` : 'no data yet'} · {reporting} of {live.length} projects reporting</>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ActionMenu label="Import projects" actions={[{ label: "Import from GitHub", onSelect: () => void openImporter("github") }, { label: "Import from Google Cloud", onSelect: () => void openImporter("google") }]}><Upload size={16} aria-hidden="true" />Import</ActionMenu>
          <Link to="/projects/new" className="btn-primary inline-flex items-center gap-2">
            <Plus size={17} aria-hidden="true" />
            Add project
          </Link>
        </div>
      </div>

      {error && (
        <div className="card mt-6 text-center">
          <p className="font-inter text-base font-semibold">Couldn’t load your portfolio</p>
          <p className="mt-1 font-inter text-sm text-ink-muted">{error}</p>
          <button className="btn-primary mt-4" onClick={refresh}>
            Try again
          </button>
        </div>
      )}

      {entries === null && !error && (
        <div className="mt-6 overflow-hidden rounded-2xl border border-line bg-surface" aria-label="Loading projects">
          <div className="skeleton m-6 h-24" />
          {[0, 1, 2, 3].map((i) => <div key={i} className="flex gap-6 border-t border-line px-5 py-4"><div className="skeleton h-5 w-40" /><div className="skeleton h-5 w-28" /><div className="skeleton h-5 flex-1" /></div>)}
        </div>
      )}

      {onboarding && (
        <div className="card mt-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-inter text-lg font-semibold">Get set up in three steps</h2>
              <p className="mt-1 text-sm text-ink-muted">Add a project, connect a source, and your first chart appears.</p>
            </div>
            <button
              className="rounded-lg px-2 py-1 font-inter text-sm text-ink-muted transition-colors duration-150 hover:bg-inset hover:text-ink"
              onClick={dismissOnboarding}
              aria-label="Dismiss setup guide"
            >
              Dismiss
            </button>
          </div>
          <ol className="mt-4 flex flex-col gap-3">
            <OnboardingStep
              done={onboarding.hasProject}
              title="Add your first project"
              blurb="Just a name — details can wait."
              action={!onboarding.hasProject ? { to: '/projects/new', label: 'Add project' } : undefined}
            />
            <OnboardingStep
              done={onboarding.hasConnector}
              title="Connect a data source"
              blurb="Firebase, Supabase, Stripe, Vercel, Sentry, and more — or your own backend."
              action={
                onboarding.hasProject && !onboarding.hasConnector && onboarding.firstOpen
                  ? { to: `/projects/${onboarding.firstOpen.project.id}?tab=sources`, label: 'Connect now' }
                  : undefined
              }
            />
            <OnboardingStep
              done={onboarding.hasMetric}
              title="See your first metric"
              blurb="Charts appear here on their own once data arrives."
            />
          </ol>
        </div>
      )}

      <DigestPanel refreshKey={attempt} aside={focus ? <FocusChart focus={focus} /> : undefined} />

      {entries !== null && entries.length === 0 && !onboarding && (
        <div className="card mt-6 text-center">
          <p className="text-lg font-medium text-ink">Add your first project</p>
          <p className="mt-1 text-sm text-ink-muted">A name is enough for now — you can connect live data right after.</p>
          <Link to="/projects/new" className="btn-primary mt-4 inline-block">
            Add project
          </Link>
        </div>
      )}

      {entries !== null && entries.length > 0 && (
        <section aria-labelledby="projects-heading" className="mt-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2">
              <h2 id="projects-heading" className="text-base font-medium">Projects</h2>
              <div role="group" aria-label="Show projects" className="flex max-w-full gap-1 overflow-x-auto">
                {VIEWS.filter((v) => v.id !== 'archived' || counts.archived > 0).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={view === v.id}
                    onClick={() => setView(v.id)}
                    className={`inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-sm font-medium transition-colors ${view === v.id ? 'bg-inset text-ink' : 'text-ink-muted hover:text-ink'}`}
                  >
                    {v.label}<span className="font-mono text-xs text-ink-muted">{counts[v.id]}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex w-full items-center gap-2 sm:w-auto">
              <label className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                <Search size={15} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-ink-muted" />
                <input aria-label="Search projects" className="input py-2 pl-9 text-sm" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <label className="flex shrink-0 items-center gap-2 text-sm text-ink-muted">
                <span className="sr-only">Sort</span>
                <select aria-label="Sort projects" className="input w-auto py-2 text-sm" value={sort} onChange={(e) => setSort(e.target.value as UserPrefs['portfolioSort'])}>
                  <option value="attention">Needs you first</option>
                  <option value="updated">Recently updated</option>
                  <option value="name">Name</option>
                </select>
              </label>
            </div>
          </div>
          {filtered.length > 0
            ? <ProjectsTable entries={filtered} onRemove={(entry) => { setRemoveError(null); setRemoveTarget(entry) }} />
            : <p className="mt-3 rounded-2xl border border-line bg-surface px-5 py-6 text-sm text-ink-muted">{query ? <>No projects match “{query}”. </> : 'Nothing here right now. '}<button className="text-link" onClick={() => { setQuery(''); setView('all') }}>Show all projects</button></p>}
          <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted" aria-hidden="true">
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[3px] rounded-[1px] bg-mint-pulse" />Data arrived</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[3px] rounded-[1px] bg-coral-emphasis" />Alert firing</span>
            <span className="inline-flex items-center gap-1.5"><span className="h-3 w-[3px] rounded-[1px] bg-line" />No data</span>
          </p>
        </section>
      )}

      {picker && (
        <ImportPicker
          title={picker.kind === 'github' ? 'Import from GitHub' : 'Import from Google Cloud'}
          subtitle={
            picker.kind === 'github'
              ? 'Choose repos to add as projects. Names are editable; links come along automatically.'
              : 'Choose cloud projects to add. Their IDs are kept in the project notes.'
          }
          items={picker.items}
          loading={picker.loading}
          error={picker.error}
          onRefresh={refreshPicker}
          onImport={async (selections) => {
            await importSelected(selections)
            refresh()
          }}
          onClose={() => setPicker(null)}
        />
      )}

      <Toast message={toast.message} onDismiss={toast.dismiss} />

      {removeTarget && (
        <ConfirmDialog
          title={`Remove “${removeTarget.project.name}”?`}
          body={
            <>
              <p>
                This permanently deletes the project and everything attached to it — data sources,
                metrics history, and alert rules. It can’t be undone.
              </p>
              <p className="mt-2">
                Only want it out of the way for now? Open the project and use Archive instead —
                archived projects keep their history and can be restored.
              </p>
            </>
          }
          confirmWord={removeTarget.project.name}
          confirmLabel="Remove permanently"
          busy={removeBusy}
          error={removeError}
          onConfirm={() => void confirmRemoval()}
          onCancel={() => { setRemoveTarget(null); setRemoveError(null) }}
        />
      )}
    </div>
  )
}
