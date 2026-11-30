import { dailyHistory } from '../src/insights/history';
import { buildDigest, renderDigestHtml, renderDigestText, type DigestProjectInput } from '../src/insights/digest';
import { digestPrefs, isDigestDue, localClock } from '../src/insights/schedule';
import { buildKeyTrend, dailyValues, dayRange, detectAnomaly, pctChange, polarity, weekOverWeek, type DayRow } from '../src/insights/trends';

const NOW = new Date('2026-11-30T15:00:00Z');

/** Daily rows from an array of values ending today (null = no sample). */
function rows(values: Array<number | null>, now = NOW): DayRow[] {
  const dates = dayRange(now, values.length);
  return values.flatMap((v, i) => (v === null ? [] : [{ date: dates[i]!, sum: v, last: v, count: 1 }]));
}

describe('trends', () => {
  it('builds an oldest-first UTC day range ending today', () => {
    expect(dayRange(NOW, 3)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30']);
  });

  it('uses sums for counters and the last reading for snapshots', () => {
    const dates = ['2026-11-29', '2026-11-30'];
    const r: DayRow[] = [{ date: '2026-11-30', sum: 30, last: 12, count: 3 }];
    expect(dailyValues(r, dates, 'sum')).toEqual([null, 30]);
    expect(dailyValues(r, dates, 'last')).toEqual([null, 12]);
  });

  it('compares weekly totals for counters and latest readings for snapshots', () => {
    const v = [...Array(7).fill(10), ...Array(7).fill(15)];
    expect(weekOverWeek(v, 'sum')).toEqual({ current: 105, previous: 70, deltaPct: 50 });
    const snap = [100, ...Array(6).fill(null), 120, ...Array(6).fill(null)];
    expect(weekOverWeek(snap, 'last')).toEqual({ current: 120, previous: 100, deltaPct: 20 });
  });

  it('has no delta without a previous week, and handles zero baselines', () => {
    expect(weekOverWeek([...Array(7).fill(null), ...Array(7).fill(1)], 'sum').deltaPct).toBeNull();
    expect(pctChange(0, 0)).toBe(0);
    expect(pctChange(5, 0)).toBeNull();
  });

  it('knows which direction is bad news', () => {
    expect(polarity('error_metrics', 'error_count')).toBe('higher_is_worse');
    expect(polarity('custom', 'failed_deployments_24h')).toBe('higher_is_worse');
    expect(polarity('user_metrics', 'signups')).toBe('higher_is_better');
    expect(polarity('revenue_metrics', 'revenue_30d')).toBe('higher_is_better');
  });
});

describe('anomaly detection', () => {
  const steady = [20, 22, 19, 21, 20, 23, 18, 21, 20, 22, 19, 20, 21, 22];

  it('flags a counter that collapsed yesterday as a bad drop', () => {
    const t = buildKeyTrend('user_metrics', 'signups', 'sum', rows([...steady, 4, 2]), NOW);
    expect(t.anomaly).toMatchObject({ kind: 'drop', bad: true, value: 4, date: '2026-11-29' });
  });

  it('judges yesterday, not the still-filling-in today, for counters', () => {
    const t = buildKeyTrend('user_metrics', 'signups', 'sum', rows([...steady, 21, 1]), NOW);
    expect(t.anomaly).toBeNull();
  });

  it('treats an error spike as bad and a signup spike as good', () => {
    const errors = buildKeyTrend('error_metrics', 'error_count', 'sum', rows([...steady, 90, 5]), NOW);
    expect(errors.anomaly).toMatchObject({ kind: 'spike', bad: true });
    const signups = buildKeyTrend('user_metrics', 'signups', 'sum', rows([...steady, 90, 5]), NOW);
    expect(signups.anomaly).toMatchObject({ kind: 'spike', bad: false });
  });

  it('ignores normal noise and tiny absolute moves', () => {
    expect(buildKeyTrend('user_metrics', 'signups', 'sum', rows([...steady, 26, 3]), NOW).anomaly).toBeNull();
    const tiny = [1, 0, 1, 1, 0, 1, 1, 0, 1, 1];
    expect(buildKeyTrend('error_metrics', 'error_count', 'sum', rows([...tiny, 3, 0]), NOW).anomaly).toBeNull();
  });

  it('needs enough history before judging', () => {
    expect(buildKeyTrend('user_metrics', 'signups', 'sum', rows([20, 21, 19, 0, 0]), NOW).anomaly).toBeNull();
  });

  it('calls a regular reporter that went quiet for two days "silent"', () => {
    const t = buildKeyTrend('user_metrics', 'signups', 'sum', rows([...steady, null, null, null]), NOW);
    expect(t.anomaly).toMatchObject({ kind: 'silent', bad: true });
  });

  it('judges the latest snapshot reading', () => {
    const avail = [100, 100, 99.9, 100, 100, 100, 99.8, 100, 100, 100];
    const dates = dayRange(NOW, avail.length + 1);
    const a = detectAnomaly(dates, [...avail, 40], 'last', 'higher_is_better');
    expect(a).toMatchObject({ kind: 'drop', bad: true, value: 40 });
  });
});

describe('digest', () => {
  const healthy = (id: string, name: string): DigestProjectInput => ({
    id, name, connectors: [{ type: 'vercel', status: 'connected' }], firingRules: [],
    trends: [buildKeyTrend('user_metrics', 'signups', 'sum', rows([20, 21, 19, 20, 22, 20, 21, 20, 19, 21, 20, 22, 21, 20]), NOW)],
  });

  it('ranks firing alerts and failures above good news, and lists steady projects', () => {
    const d = buildDigest([
      healthy('a', 'Alpha'),
      { ...healthy('b', 'Bravo'), firingRules: [{ key: 'error_count', condition: 'above', threshold: 10 }] },
      { ...healthy('c', 'Charlie'), connectors: [{ type: 'sentry', status: 'error' }] },
      { id: 'd', name: 'Delta', connectors: [], firingRules: [], trends: [] },
      { ...healthy('e', 'Echo'), trends: [buildKeyTrend('revenue_metrics', 'mrr', 'sum', rows([...Array(7).fill(100), ...Array(7).fill(150)]), NOW)] },
    ], 'weekly', NOW);
    expect(d.items.map((i) => [i.projectName, i.severity])).toEqual([
      ['Bravo', 'critical'], ['Charlie', 'warning'], ['Echo', 'good'],
    ]);
    expect(d.items[0]!.text).toBe('Alert firing: Error count is above 10.');
    expect(d.steady).toEqual(['Alpha']);
    expect(d.unmonitored).toEqual(['Delta']);
    expect(d.headline).toBe('2 of 4 projects need a look.');
  });

  it('keeps a daily digest shorter than a weekly one', () => {
    const p = { ...healthy('e', 'Echo'), trends: [buildKeyTrend('user_metrics', 'signups', 'sum', rows([...Array(7).fill(100), ...Array(7).fill(130)]), NOW)] };
    expect(buildDigest([p], 'weekly', NOW).items).toHaveLength(1);
    expect(buildDigest([p], 'daily', NOW).items).toHaveLength(0);
  });

  it('says so plainly when everything is steady', () => {
    expect(buildDigest([healthy('a', 'Alpha')], 'daily', NOW).headline)
      .toBe('All 1 monitored project is steady. Nothing needs you today.');
  });

  it('escapes project names in HTML and links to the app', () => {
    const d = buildDigest([{ ...healthy('x', '<b>Evil</b>'), firingRules: [{ key: 'k', condition: 'below', threshold: 1 }] }], 'daily', NOW);
    const html = renderDigestHtml(d, 'https://app.example');
    expect(html).not.toContain('<b>Evil</b>');
    expect(html).toContain('&lt;b&gt;Evil&lt;/b&gt;');
    expect(html).toContain('https://app.example/projects/x');
    expect(renderDigestText(d, 'https://app.example')).toContain('https://app.example/portfolio');
  });
});

describe('digest schedule', () => {
  it('defaults to a weekly digest at 08:00 UTC and honors the legacy opt-out', () => {
    expect(digestPrefs(null)).toEqual({ frequency: 'weekly', hour: 8, timeZone: 'UTC' });
    expect(digestPrefs({ emailWeeklyDigest: false }).frequency).toBe('off');
    expect(digestPrefs({ timeZone: 'Not/AZone', digestHour: 25 })).toEqual({ frequency: 'weekly', hour: 8, timeZone: 'UTC' });
  });

  it('reads the local clock in the user time zone', () => {
    // 2026-11-30 is a Monday; 07:30 UTC is 08:30 in Lagos (UTC+1).
    expect(localClock(new Date('2026-11-30T07:30:00Z'), 'Africa/Lagos')).toEqual({ hour: 8, weekday: 1 });
  });

  it('sends daily at the local hour once, and weekly only on Monday', () => {
    const daily = { frequency: 'daily' as const, hour: 8, timeZone: 'Africa/Lagos' };
    const at = new Date('2026-12-01T07:05:00Z'); // Tuesday 08:05 Lagos
    expect(isDigestDue(daily, null, at)).toBe(true);
    expect(isDigestDue(daily, new Date('2026-12-01T07:02:00Z'), new Date('2026-12-01T07:59:00Z'))).toBe(false);
    expect(isDigestDue(daily, new Date('2026-11-30T07:02:00Z'), at)).toBe(true);
    expect(isDigestDue({ ...daily, frequency: 'weekly' }, null, at)).toBe(false);
    expect(isDigestDue({ ...daily, frequency: 'weekly' }, null, new Date('2026-11-30T07:05:00Z'))).toBe(true);
    expect(isDigestDue({ ...daily, frequency: 'off' }, null, at)).toBe(false);
  });
});

describe('anomaly detection — level shifts', () => {
  it('stops flagging once a new level has held for a few days', () => {
    const shifted = [20, 21, 19, 20, 22, 20, 21, 20, 19, 21, 60, 61, 59, 62, 60];
    expect(buildKeyTrend('user_metrics', 'signups', 'sum', rows(shifted), NOW).anomaly).toBeNull();
    const fresh = [20, 21, 19, 20, 22, 20, 21, 20, 19, 21, 20, 22, 60, 10];
    expect(buildKeyTrend('user_metrics', 'signups', 'sum', rows(fresh), NOW).anomaly).toMatchObject({ kind: 'spike' });
  });
});

describe('shared display labels', () => {
  it('match the web app copy exactly', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fs = require('node:fs') as typeof import('node:fs');
    const path = require('node:path') as typeof import('node:path');
    const web = path.resolve(__dirname, '../../src/lib/metric-labels.json');
    if (!fs.existsSync(web)) return; // backend-only checkout (e.g. Docker build context)
    const api = path.resolve(__dirname, '../src/insights/metric-labels.json');
    expect(JSON.parse(fs.readFileSync(api, 'utf8'))).toEqual(JSON.parse(fs.readFileSync(web, 'utf8')));
  });
});

describe('dailyHistory', () => {
  it('marks data days, breach days, and silent days, oldest first', () => {
    const days = dailyHistory(
      new Set(['2026-11-28', '2026-11-29', '2026-11-30']),
      [{ firedAt: new Date('2026-11-29T22:00:00Z'), resolvedAt: new Date('2026-11-29T23:00:00Z') }],
      NOW,
      4,
    );
    expect(days).toEqual(['none', 'ok', 'alert', 'ok']);
  });

  it('keeps an unresolved breach on every day since it fired', () => {
    const days = dailyHistory(new Set(), [{ firedAt: new Date('2026-11-29T05:00:00Z'), resolvedAt: null }], NOW, 3);
    expect(days).toEqual(['none', 'alert', 'alert']);
  });
});
