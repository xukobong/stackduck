/**
 * When a user's digest is due. Pure so the timezone edge cases are testable.
 *
 * Prefs (all optional, sanitized server-side):
 *  - digestFrequency: 'daily' | 'weekly' | 'off'  (legacy emailWeeklyDigest=false ⇒ off)
 *  - digestHour: 0–23 local hour to send (default 8)
 *  - timeZone: IANA zone name (default UTC)
 * Weekly digests go out on Monday morning, local time.
 */

export type DigestFrequency = 'daily' | 'weekly' | 'off';

export interface DigestPrefs {
  frequency: DigestFrequency;
  hour: number;
  timeZone: string;
}

export function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== 'string' || !tz || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function digestPrefs(raw: Record<string, unknown> | null | undefined): DigestPrefs {
  const r = raw ?? {};
  let frequency: DigestFrequency = 'weekly';
  if (r['digestFrequency'] === 'daily' || r['digestFrequency'] === 'weekly' || r['digestFrequency'] === 'off') {
    frequency = r['digestFrequency'];
  } else if (r['emailWeeklyDigest'] === false) {
    frequency = 'off';
  }
  const h = r['digestHour'];
  const hour = typeof h === 'number' && Number.isInteger(h) && h >= 0 && h <= 23 ? h : 8;
  const timeZone = isValidTimeZone(r['timeZone']) ? (r['timeZone'] as string) : 'UTC';
  return { frequency, hour, timeZone };
}

/** Local hour (0–23) and weekday (0 = Sunday) of `now` in `timeZone`. */
export function localClock(now: Date, timeZone: string): { hour: number; weekday: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23', weekday: 'short' }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const wd = parts.find((p) => p.type === 'weekday')?.value ?? 'Sun';
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(wd);
  return { hour, weekday };
}

/**
 * Due when the local hour matches and we haven't sent one recently. The
 * 20-hour guard (6 days for weekly) makes an hourly job idempotent and stops
 * DST shifts from sending twice.
 */
export function isDigestDue(prefs: DigestPrefs, lastSentAt: Date | null | undefined, now: Date): boolean {
  if (prefs.frequency === 'off') return false;
  const { hour, weekday } = localClock(now, prefs.timeZone);
  if (hour !== prefs.hour) return false;
  if (prefs.frequency === 'weekly' && weekday !== 1) return false;
  if (!lastSentAt) return true;
  const minGapH = prefs.frequency === 'weekly' ? 6 * 24 : 20;
  return now.getTime() - lastSentAt.getTime() >= minGapH * 3_600_000;
}
