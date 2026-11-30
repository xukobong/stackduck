import { api } from './api'
import { getSessionUser } from './session'

/**
 * User preferences, stored on the backend user row (`prefs` column, merged
 * against an allowlist server-side). Falls back to defaults when signed out.
 */
export interface UserPrefs {
  /** Default chart window on project detail, in days. */
  defaultWindowDays: 7 | 30 | 90
  /** Portfolio home sort order. */
  portfolioSort: 'attention' | 'updated' | 'name'
  /** Email: occasional product announcements. */
  emailProductUpdates: boolean
  /** Email: weekly metrics digest per project. Superseded by digestFrequency. */
  emailWeeklyDigest: boolean
  /** How often the "what changed" digest is emailed. */
  digestFrequency: 'daily' | 'weekly' | 'off'
  /** Local hour (0–23) to send it. */
  digestHour: number
  /** IANA time zone the hour is in. */
  timeZone: string
  /** Pro: chat destination for the digest; set via /v1/digest/chat. */
  digestChat?: { channel: 'slack' | 'discord' | 'telegram'; target: string } | null
}

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

export const DEFAULT_PREFS: UserPrefs = {
  defaultWindowDays: 30,
  portfolioSort: 'attention',
  emailProductUpdates: true,
  emailWeeklyDigest: true,
  digestFrequency: 'weekly',
  digestHour: 8,
  timeZone: browserTimeZone(),
}

export function coercePrefs(raw: unknown): UserPrefs {
  const r = (raw ?? {}) as Partial<UserPrefs>
  return {
    defaultWindowDays: r.defaultWindowDays === 7 || r.defaultWindowDays === 90 ? r.defaultWindowDays : 30,
    portfolioSort: r.portfolioSort === 'name' || r.portfolioSort === 'updated' ? r.portfolioSort : 'attention',
    emailProductUpdates: r.emailProductUpdates === false ? false : true,
    emailWeeklyDigest: r.emailWeeklyDigest === false ? false : true,
    // Mirrors backend/src/insights/schedule.ts digestPrefs().
    digestFrequency: r.digestFrequency === 'daily' || r.digestFrequency === 'weekly' || r.digestFrequency === 'off'
      ? r.digestFrequency : r.emailWeeklyDigest === false ? 'off' : 'weekly',
    digestHour: typeof r.digestHour === 'number' && r.digestHour >= 0 && r.digestHour <= 23 ? r.digestHour : 8,
    timeZone: typeof r.timeZone === 'string' && r.timeZone ? r.timeZone : browserTimeZone(),
    digestChat: r.digestChat && typeof r.digestChat === 'object' ? r.digestChat : null,
  }
}

export async function loadUserPrefs(): Promise<UserPrefs> {
  try {
    const user = getSessionUser()
    if (user?.prefs) return coercePrefs(user.prefs)
    const res = await api<{ user: { prefs?: Partial<UserPrefs> | null } }>('/v1/auth/me')
    return coercePrefs(res.user.prefs)
  } catch {
    return DEFAULT_PREFS
  }
}

export async function saveUserPrefs(prefs: UserPrefs): Promise<UserPrefs> {
  const res = await api<{ user: { prefs?: Partial<UserPrefs> | null } }>('/v1/auth/me', {
    method: 'PATCH',
    body: JSON.stringify({ prefs }),
  })
  return coercePrefs(res.user.prefs)
}
