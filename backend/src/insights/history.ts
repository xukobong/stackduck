import { dayRange } from './trends';

/**
 * One cell per UTC day in the portfolio's 30-day strip:
 * - `alert`: an alert rule was breaching at some point that day
 * - `ok`: data arrived and nothing was breaching
 * - `none`: no data arrived (not connected yet, or the source was silent)
 */
export type DayState = 'ok' | 'alert' | 'none';

export const HISTORY_DAYS = 30;

const DAY_MS = 86_400_000;

export function dailyHistory(
  dataDays: ReadonlySet<string>,
  firings: ReadonlyArray<{ firedAt: Date; resolvedAt?: Date | null }>,
  now: Date,
  days = HISTORY_DAYS,
): DayState[] {
  return dayRange(now, days).map((day) => {
    const start = Date.parse(`${day}T00:00:00Z`);
    const end = start + DAY_MS;
    const breaching = firings.some((f) => f.firedAt.getTime() < end && (!f.resolvedAt || f.resolvedAt.getTime() >= start));
    if (breaching) return 'alert';
    return dataDays.has(day) ? 'ok' : 'none';
  });
}
