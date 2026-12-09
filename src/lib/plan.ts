import { useEffect, useState } from 'react'
import { api } from './api'
import type { PlanLimits } from './billing'

export interface PlanInfo extends PlanLimits {
  plan: 'free' | 'pro'
  /** False while everything is free (early access or self-hosted). */
  billingEnforced: boolean
}

let cached: Promise<PlanInfo> | null = null

/** The signed-in user's plan. Null while loading or if it can't be read. */
export function usePlan(): PlanInfo | null {
  const [plan, setPlan] = useState<PlanInfo | null>(null)
  useEffect(() => {
    cached ??= api<PlanInfo>('/v1/billing/me')
    let alive = true
    cached.then((p) => { if (alive) setPlan(p) }).catch(() => { cached = null })
    return () => { alive = false }
  }, [])
  return plan
}
