import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { api, loadErrorMessage } from './api'
import type { ProjectListEntry } from './contracts'

interface PortfolioState {
  /** Null while loading. */
  entries: ProjectListEntry[] | null
  error: string | null
  reload: () => void
  /** Local edits (e.g. after a removal) without a round trip. */
  setEntries: (update: (prev: ProjectListEntry[] | null) => ProjectListEntry[] | null) => void
}

const PortfolioContext = createContext<PortfolioState | null>(null)

/**
 * One copy of the project list for the signed-in app: the sidebar and the
 * Today screen read the same data instead of fetching it twice.
 */
export function PortfolioProvider({ children }: { children: ReactNode }) {
  const [entries, setEntriesState] = useState<ProjectListEntry[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    setError(null)
    api<{ projects: ProjectListEntry[] }>('/v1/projects')
      .then((r) => { if (!cancelled) setEntriesState(r.projects) })
      .catch((e) => { if (!cancelled) setError(loadErrorMessage('your portfolio', e)) })
    return () => { cancelled = true }
  }, [attempt])

  const reload = useCallback(() => setAttempt((a) => a + 1), [])

  // Keep the list current without polling: refetch when coming back to Today,
  // or when opening a project the list doesn't know yet (just created).
  const { pathname } = useLocation()
  const firstPath = useRef(true)
  useEffect(() => {
    if (firstPath.current) { firstPath.current = false; return }
    const id = /^\/projects\/([^/]+)$/.exec(pathname)?.[1]
    if (pathname === '/portfolio' || (id && id !== 'new' && entries && !entries.some((e) => e.project.id === id))) reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])
  const setEntries = useCallback((update: (prev: ProjectListEntry[] | null) => ProjectListEntry[] | null) => setEntriesState(update), [])

  return <PortfolioContext.Provider value={{ entries, error, reload, setEntries }}>{children}</PortfolioContext.Provider>
}

export function usePortfolio(): PortfolioState {
  const ctx = useContext(PortfolioContext)
  if (!ctx) throw new Error('usePortfolio must be used inside <PortfolioProvider>')
  return ctx
}

/** Most recent sample across a project's key metrics. */
export function lastSampleAt(entry: ProjectListEntry): string | undefined {
  return entry.keyMetrics.map((m) => m.at).filter(Boolean).sort().slice(-1)[0]
}

/** Short age for tight spaces: "4m", "2h", "3d". */
export function shortAge(iso?: string, now = Date.now()): string {
  if (!iso || !Number.isFinite(Date.parse(iso))) return '—'
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000))
  return minutes < 1 ? 'now' : minutes < 60 ? `${minutes}m` : minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`
}
