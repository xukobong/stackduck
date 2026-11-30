import type { MetricType } from '../common/types';

/**
 * Pure trend math shared by the portfolio cards, the project page, and the
 * digest. Everything here works on one value per UTC day so the numbers a
 * user sees on a card, in an email, and in a chart always agree.
 *
 * Kept free of database access so it can be unit-tested with plain arrays.
 */

export type Aggregation = 'sum' | 'last';
/** Which direction is bad news for this metric. */
export type Polarity = 'higher_is_better' | 'higher_is_worse';

export interface DayRow {
  /** YYYY-MM-DD (UTC). */
  date: string;
  sum: number;
  last: number | null;
  count: number;
}

export interface WeekOverWeek {
  current: number | null;
  previous: number | null;
  /** Percent change, rounded to one decimal. Null when there is no baseline. */
  deltaPct: number | null;
}

export interface Anomaly {
  kind: 'spike' | 'drop' | 'silent';
  /** The day that was judged (YYYY-MM-DD). */
  date: string;
  value: number | null;
  baseline: number;
  /** Percent difference from baseline; null for `silent`. */
  pct: number | null;
  /** True when the direction is bad news for this metric (polarity-aware). */
  bad: boolean;
}

const DAY_MS = 86_400_000;

export function utcDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** The `days` UTC dates ending on (and including) `end`. Oldest first. */
export function dayRange(end: Date, days: number): string[] {
  const endMs = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  return Array.from({ length: days }, (_, i) => utcDay(new Date(endMs - (days - 1 - i) * DAY_MS)));
}

/**
 * One value per day over `dates`, null where no sample landed. Counters use
 * the day's sum; snapshots (total users, availability…) use the day's last
 * value, because adding up "total users" readings means nothing.
 */
export function dailyValues(rows: DayRow[], dates: string[], aggregation: Aggregation): Array<number | null> {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return dates.map((d) => {
    const r = byDate.get(d);
    if (!r || r.count === 0) return null;
    return aggregation === 'sum' ? r.sum : (r.last ?? null);
  });
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function lastNonNull(values: Array<number | null>): number | null {
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const v = values[i];
    if (v !== null && v !== undefined) return v;
  }
  return null;
}

/** Percent change from `previous` to `current`, or null when undefined. */
export function pctChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  if (previous === 0) return current === 0 ? 0 : null;
  return round1(((current - previous) / Math.abs(previous)) * 100);
}

/**
 * Last 7 days vs the 7 before. Needs at least 14 daily values (oldest
 * first). Counters compare weekly totals; snapshots compare the latest
 * reading of each week.
 */
export function weekOverWeek(values: Array<number | null>, aggregation: Aggregation): WeekOverWeek {
  const recent = values.slice(-7);
  const prior = values.slice(-14, -7);
  const has = (xs: Array<number | null>) => xs.some((v) => v !== null);
  let current: number | null = null;
  let previous: number | null = null;
  if (aggregation === 'sum') {
    current = has(recent) ? recent.reduce<number>((a, v) => a + (v ?? 0), 0) : null;
    previous = has(prior) ? prior.reduce<number>((a, v) => a + (v ?? 0), 0) : null;
  } else {
    current = lastNonNull(recent);
    previous = lastNonNull(prior);
  }
  return { current, previous, deltaPct: pctChange(current, previous) };
}

const WORSE_WORDS = ['error', 'fail', 'down', 'crash', 'exception', 'churn', 'refund', 'dispute', 'latency', 'in_progress'];

/** Errors and failures going up is bad; users, revenue, and uptime going down is bad. */
export function polarity(metricType: MetricType | string, key: string): Polarity {
  if (metricType === 'error_metrics') return 'higher_is_worse';
  const k = key.toLowerCase();
  return WORSE_WORDS.some((w) => k.includes(w)) ? 'higher_is_worse' : 'higher_is_better';
}

export interface AnomalyOptions {
  /** Minimum baseline days with data before we judge anything. */
  minBaselineDays?: number;
  /** Robust z-score needed to call something unusual. */
  zThreshold?: number;
  /** Minimum relative move from baseline (0.3 = 30%). */
  minRelativeChange?: number;
  /** Minimum absolute move, so 1 → 3 errors is not a "200% spike". */
  minAbsoluteChange?: number;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Flags the most recent complete day when it is far outside the metric's own
 * recent history — no thresholds for the user to pick.
 *
 * Uses median + MAD instead of mean + stddev so one past outlier doesn't hide
 * the next one. For counters the judged day is yesterday (today is still
 * filling in); for snapshots it is the latest reading. A counter that
 * reported most days and then went quiet for two full days is `silent`.
 *
 * `values` is oldest first and ends on today.
 */
export function detectAnomaly(
  dates: string[],
  values: Array<number | null>,
  aggregation: Aggregation,
  pol: Polarity,
  opts: AnomalyOptions = {},
): Anomaly | null {
  const minBaselineDays = opts.minBaselineDays ?? 7;
  const zThreshold = opts.zThreshold ?? 3.5;
  const minRel = opts.minRelativeChange ?? 0.3;
  const minAbs = opts.minAbsoluteChange ?? 3;
  if (values.length < minBaselineDays + 2) return null;

  // Counters judge the last complete day; snapshots judge the latest reading.
  let idx = aggregation === 'sum' ? values.length - 2 : values.length - 1;
  if (aggregation === 'last') {
    while (idx >= 0 && values[idx] === null) idx -= 1;
    if (idx < 0) return null;
  }
  const baselineVals = values.slice(Math.max(0, idx - 21), idx).filter((v): v is number => v !== null);
  if (baselineVals.length < minBaselineDays) return null;
  const base = median(baselineVals);

  if (aggregation === 'sum') {
    // Silence: the source reported on most baseline days, then nothing for
    // the last two complete days. That's usually a broken integration.
    const lastTwo = values.slice(-3, -1);
    // Share of days that reported since the source first appeared, so a
    // two-week-old integration isn't judged against three weeks of nothing.
    const windowStart = Math.max(0, idx - 21);
    const first = values.findIndex((x, i) => i >= windowStart && x !== null);
    const reportedShare = first >= 0 && first < idx ? baselineVals.length / (idx - first) : 0;
    if (lastTwo.length === 2 && lastTwo.every((v) => v === null) && reportedShare >= 0.8 && base > 0) {
      return { kind: 'silent', date: dates[values.length - 2]!, value: null, baseline: base, pct: null, bad: true };
    }
  }

  const v = values[idx];
  if (v === null || v === undefined) return null;
  const mad = median(baselineVals.map((x) => Math.abs(x - base)));
  // 1.4826 scales MAD to a stddev for normal data. The floor stops a perfectly
  // flat history from turning every wobble into an infinite z-score.
  const scale = Math.max(mad * 1.4826, Math.abs(base) * 0.05, 1);
  const z = (v - base) / scale;
  const diff = v - base;
  const rel = Math.abs(diff) / Math.max(Math.abs(base), 1);
  if (Math.abs(z) < zThreshold || rel < minRel || Math.abs(diff) < minAbs) return null;
  // A level shift that already happened days ago is the new normal, not news:
  // the value must also stand out from the last few readings.
  const recent = values.slice(0, idx).filter((x): x is number => x !== null).slice(-3);
  if (recent.length === 3) {
    const r = median(recent);
    if (Math.abs(v - r) / Math.max(Math.abs(r), 1) < minRel) return null;
  }
  const kind = diff > 0 ? 'spike' : 'drop';
  const bad = pol === 'higher_is_worse' ? kind === 'spike' : kind === 'drop';
  return { kind, date: dates[idx]!, value: v, baseline: base, pct: round1((diff / Math.max(Math.abs(base), 1)) * 100), bad };
}

export interface KeyTrend {
  metricType: string;
  key: string;
  aggregation: Aggregation;
  /** Last 14 daily values, oldest first (sparkline). */
  spark: Array<number | null>;
  wow: WeekOverWeek;
  anomaly: Anomaly | null;
  polarity: Polarity;
}

/** Builds the full trend for one key from 28 days of daily rows ending `now`. */
export function buildKeyTrend(
  metricType: string, key: string, aggregation: Aggregation, rows: DayRow[], now: Date,
): KeyTrend {
  const dates = dayRange(now, 28);
  const values = dailyValues(rows, dates, aggregation);
  const pol = polarity(metricType, key);
  return {
    metricType, key, aggregation,
    spark: values.slice(-14),
    wow: weekOverWeek(values, aggregation),
    anomaly: detectAnomaly(dates, values, aggregation, pol),
    polarity: pol,
  };
}
