import { useEffect, useState } from 'react'
import { api } from './api'
import { getPlans, type PlanLimits } from './billing'

export interface PlanInfo extends PlanLimits {
  plan: 'free' | 'pro'
  /** False while everything is free (early access or self-hosted). */
  billingEnforced: boolean
  /** The user's newest Bachs subscription, when billing is set up and they have had one. */
  subscription?: {
    status: string
    period: 'monthly' | 'yearly'
    currentPeriodEnd: string | null
    cancelAtPeriodEnd: boolean
  } | null
}

let cached: Promise<PlanInfo> | null = null

/** The signed-in user's plan. Null while loading or if it can't be read. */
export function usePlan(enabled = true): PlanInfo | null {
  const [plan, setPlan] = useState<PlanInfo | null>(null)
  useEffect(() => {
    if (!enabled) return
    cached ??= api<PlanInfo>('/v1/billing/me')
    let alive = true
    cached.then((p) => { if (alive) setPlan(p) }).catch(() => { cached = null })
    return () => { alive = false }
  }, [enabled])
  return enabled ? plan : null
}

/** Forget the cached plan, so the next read asks the API again (after checkout). */
export function refreshPlan(): Promise<PlanInfo> {
  cached = api<PlanInfo>('/v1/billing/me')
  cached.catch(() => { cached = null })
  return cached
}

let catalog: Promise<boolean> | null = null

/**
 * True until billing opens (the API reports billingEnforced; older APIs: no
 * paid plan offered yet), so public copy says
 * "free during early access" instead of quoting limits nobody is held to.
 * Assumes early access while loading or if the catalog can't be read.
 */
export function useEarlyAccess(): boolean {
  const [early, setEarly] = useState(true)
  useEffect(() => {
    catalog ??= getPlans().then((r) => (r.billingEnforced === undefined ? !r.plans.some((p) => p.offered) : !r.billingEnforced)).catch(() => { catalog = null; return true })
    let alive = true
    void catalog.then((v) => { if (alive) setEarly(v) })
    return () => { alive = false }
  }, [])
  return early
}
