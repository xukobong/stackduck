import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowRight, Check } from '../components/icons'
import { api, ApiError } from '../lib/api'
import { connectedMessage, connectorName } from '../lib/connectors'
import ConnectorPicker, { type ConnectableType, useConnectorSuggestions } from '../components/ConnectorPicker'
import ConnectorSetup from '../components/connect/ConnectorSetup'
import type { CreatedProject } from '../lib/contracts'
import type { Project } from '../types'

type Phase = 'create' | 'connect'

/** Name → Connect → Done. Finishing a connection opens the project, which is "Done". */
function FlowSteps({ phase }: { phase: Phase }) {
  const steps = ['Name', 'Connect', 'Done']
  const active = phase === 'create' ? 0 : 1
  return (
    <ol className="flex w-full items-center gap-2" aria-label="Setup progress">
      {steps.map((label, i) => (
        <li key={label} className="flex items-center gap-2">
          <span
            aria-current={i === active ? 'step' : undefined}
            className={`flex h-8 w-8 items-center justify-center rounded-full font-inter text-xs font-semibold transition-colors duration-150 ${
              i < active ? 'bg-mint-pulse text-inkwell-navy' : i === active ? 'bg-primary text-on-primary' : 'bg-inset text-ink-muted'
            }`}
          >
            {i < active ? <Check size={14} strokeWidth={3} aria-hidden="true" /> : i + 1}
          </span>
          <span className={`font-inter text-sm font-medium ${i === active ? 'text-ink' : 'text-ink-muted'}`}>{label}</span>
          {i < steps.length - 1 && <span className={`mx-1 h-px min-w-4 flex-1 ${i < active ? 'bg-mint-pulse' : 'bg-line'}`} aria-hidden="true" />}
        </li>
      ))}
    </ol>
  )
}

/**
 * Add Project flow (per spec):
 * Step 1 — name only required, rest optional.
 * Step 2 — immediate optional connector prompt (Firebase / Webhook / do later).
 */
export default function AddProject() {
  const navigate = useNavigate()
  const [phase, setPhase] = useState<Phase>('create')
  const [project, setProject] = useState<Project | null>(null)
  const suggestions = useConnectorSuggestions(project?.id)

  // Step 1 fields
  const [name, setName] = useState('')
  const [showOptional, setShowOptional] = useState(false)
  const [description, setDescription] = useState('')
  const [stackTags, setStackTags] = useState('')
  const [repoUrl, setRepoUrl] = useState('')
  const [liveUrl, setLiveUrl] = useState('')
  const [environment, setEnvironment] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [atLimit, setAtLimit] = useState(false)
  const [busy, setBusy] = useState(false)

  // Step 2
  const [connectorChoice, setConnectorChoice] = useState<ConnectableType | null>(null)

  async function onCreate(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setAtLimit(false)
    setBusy(true)
    try {
      const body: Record<string, unknown> = { name: name.trim() }
      if (description.trim()) body.description = description.trim()
      if (stackTags.trim()) body.stackTags = stackTags.split(',').map((t) => t.trim()).filter(Boolean)
      if (repoUrl.trim()) body.repoUrl = repoUrl.trim()
      if (liveUrl.trim()) body.liveUrl = liveUrl.trim()
      if (environment) body.environment = environment
      if (notes.trim()) body.notes = notes.trim()
      const res = await api<CreatedProject>('/v1/projects', { method: 'POST', body: JSON.stringify(body) })
      setProject(res.project)
      setPhase('connect')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not create project.')
      setAtLimit(err instanceof ApiError && err.code === 'plan_limit')
    } finally {
      setBusy(false)
    }
  }

  function finishConnecting(type: ConnectableType) {
    sessionStorage.setItem('stackduck:just-connected', connectedMessage(type))
    navigate(`/projects/${project!.id}`)
  }

  if (phase === 'connect' && project) {
    return (
      <div className="mx-auto mt-8 max-w-2xl"><Link to="/portfolio" className="text-link mb-5 inline-flex min-h-11 items-center text-sm">Back to portfolio</Link>
        <FlowSteps phase={phase} />
        <div className="card mt-4">
          <p className="badge badge-success">Project created</p>
          <h1 className="workspace-title">Want to connect live data?</h1>
          <p className="mt-1 text-sm text-ink-muted">
            {project.name} is ready. Connect a source now, or open the project and add one later.{' '}
            <Link to="/docs/connect" className="text-link-emphasis text-link">Where do the credentials come from? <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" /></Link>
          </p>


          {!connectorChoice ? (
            <div className="mt-6">
              <ConnectorPicker suggestions={suggestions} connectedTypes={[]} onSelect={setConnectorChoice} />
            </div>
          ) : (
            <div className="mt-6">
              <h2 className="mb-3 text-sm font-semibold">Connect {connectorName(connectorChoice)}</h2>
              <ConnectorSetup
                projectId={project.id}
                type={connectorChoice}
                repoUrl={project.repoUrl}
                liveUrl={project.liveUrl}
                onConnected={finishConnecting}
                onCancel={() => setConnectorChoice(null)}
                cancelLabel="Back"
              />
            </div>
          )}

          <div className="mt-6 border-t border-line pt-4">
            <Link to={project ? `/projects/${project.id}` : '/'} className="btn-primary">
              Connect later — open project <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto mt-8 max-w-xl"><Link to="/portfolio" className="text-link mb-5 inline-flex min-h-11 items-center text-sm">Back to portfolio</Link>
      <FlowSteps phase={phase} />
      <div className="card mt-5">
        <p className="font-inter text-xs font-medium text-ink-muted">Step 1 of 3 · Catalog</p>
        <h1 className="workspace-title">Add a project</h1>
        <p className="mt-1 text-sm text-ink-muted">Only the name is required. Everything else can be filled in later.</p>
        <form onSubmit={(e) => void onCreate(e)} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1 text-sm font-medium">
            Name *
            <input className="input" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tabmeet" />
          </label>
          <button type="button" aria-expanded={showOptional} className="text-link self-start text-sm" onClick={() => setShowOptional((s) => !s)}>
            {showOptional ? 'Hide optional fields −' : 'Add details (optional) +'}
          </button>
          {showOptional && (
            <>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Description
                <input className="input" value={description} onChange={(e) => setDescription(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Stack tags (comma-separated)
                <input className="input" value={stackTags} onChange={(e) => setStackTags(e.target.value)} placeholder="firebase, react, typescript" />
              </label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Repo URL
                  <input className="input" value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} />
                </label>
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Live URL
                  <input className="input" value={liveUrl} onChange={(e) => setLiveUrl(e.target.value)} />
                </label>
              </div>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Environment
                <select className="input" value={environment} onChange={(e) => setEnvironment(e.target.value)}>
                  <option value="">—</option>
                  <option value="production">production</option>
                  <option value="staging">staging</option>
                  <option value="development">development</option>
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm font-medium">
                Notes
                <textarea className="input" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
            </>
          )}
          {error && <p role="alert" className="text-sm text-coral-emphasis">{error}{atLimit && <> <Link className="text-link" to="/pricing">See Pro</Link></>}</p>}
          <button className="btn-primary" type="submit" disabled={busy || !name.trim()}>
            {busy ? 'Creating…' : 'Create project'}
          </button>
          <p className="text-sm text-ink-muted">
            Not sure what to connect? <Link to="/docs/connect" className="text-link-emphasis text-link">How connecting works <ArrowRight size={14} className="ml-1 inline" aria-hidden="true" /></Link>
          </p>
        </form>
      </div>
    </div>
  )
}
