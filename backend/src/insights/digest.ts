import { connectorName, formatNumber, humanKeyLabel } from './labels';
import type { KeyTrend } from './trends';

/**
 * The "what changed across your portfolio" digest. Pure: takes a snapshot of
 * each project and returns a ranked list of findings, so the same content can
 * be rendered to email, Slack, Discord, or Telegram.
 */

export type DigestPeriod = 'daily' | 'weekly';
export type Severity = 'critical' | 'warning' | 'good' | 'info';

export interface DigestProjectInput {
  id: string;
  name: string;
  connectors: Array<{ type: string; status: 'connected' | 'error' | 'pending'; lastError?: string | null }>;
  firingRules: Array<{ key: string; condition: 'above' | 'below'; threshold: number }>;
  trends: KeyTrend[];
}

export interface DigestItem {
  projectId: string;
  projectName: string;
  severity: Severity;
  text: string;
}

export interface Digest {
  period: DigestPeriod;
  generatedAt: string;
  headline: string;
  items: DigestItem[];
  /** Monitored projects with nothing notable to report. */
  steady: string[];
  /** Projects with no data source connected. */
  unmonitored: string[];
  counts: { projects: number; needsAttention: number };
}

const RANK: Record<Severity, number> = { critical: 0, warning: 1, good: 2, info: 3 };
/** Week-over-week moves smaller than this aren't news. Daily digests stay shorter. */
const WOW_MIN_PCT: Record<DigestPeriod, number> = { daily: 40, weekly: 20 };

/** "92%" / "4.5%" — the sentence's verb already carries the direction. */
function pctText(pct: number): string {
  const a = Math.abs(pct);
  return `${a >= 10 ? Math.round(a) : a}%`;
}

function trendItems(p: DigestProjectInput, period: DigestPeriod): DigestItem[] {
  const items: DigestItem[] = [];
  for (const t of p.trends) {
    const label = humanKeyLabel(t.key);
    const a = t.anomaly;
    if (a) {
      if (a.kind === 'silent') {
        items.push({ projectId: p.id, projectName: p.name, severity: 'warning', text: `${label} stopped reporting — no data for 2 days (usually ~${formatNumber(a.baseline)}/day).` });
      } else {
        const verb = a.kind === 'spike' ? 'jumped' : 'dropped';
        const when = t.aggregation === 'sum' ? 'yesterday' : 'now';
        items.push({
          projectId: p.id, projectName: p.name,
          severity: a.bad ? 'critical' : 'good',
          text: `${label} ${verb} ${pctText(a.pct ?? 0)} vs usual — ${formatNumber(a.value ?? 0)} ${when}, typically ~${formatNumber(a.baseline)}.`,
        });
      }
      continue; // an anomaly already tells the story for this key
    }
    const { deltaPct, current, previous } = t.wow;
    if (deltaPct === null || current === null || previous === null) continue;
    if (Math.abs(deltaPct) < WOW_MIN_PCT[period]) continue;
    // Tiny numbers make huge percentages: 1 → 2 signups is not "+100% growth".
    if (Math.max(Math.abs(current), Math.abs(previous)) < 5) continue;
    const up = deltaPct > 0;
    const goodNews = t.polarity === 'higher_is_worse' ? !up : up;
    items.push({
      projectId: p.id, projectName: p.name,
      severity: goodNews ? 'good' : 'warning',
      text: `${label} ${up ? 'up' : 'down'} ${pctText(deltaPct)} week over week (${formatNumber(current)} vs ${formatNumber(previous)}).`,
    });
  }
  return items;
}

export function buildDigest(projects: DigestProjectInput[], period: DigestPeriod, now = new Date()): Digest {
  const items: DigestItem[] = [];
  const steady: string[] = [];
  const unmonitored: string[] = [];
  for (const p of projects) {
    if (!p.connectors.length) {
      unmonitored.push(p.name);
      continue;
    }
    const mine: DigestItem[] = [];
    for (const r of p.firingRules) {
      mine.push({
        projectId: p.id, projectName: p.name, severity: 'critical',
        text: `Alert firing: ${humanKeyLabel(r.key)} is ${r.condition} ${formatNumber(r.threshold)}.`,
      });
    }
    for (const c of p.connectors.filter((c) => c.status === 'error')) {
      mine.push({
        projectId: p.id, projectName: p.name, severity: 'warning',
        text: `${connectorName(c.type)} connection is failing — data from it has stopped. Reconnect it from the project page.`,
      });
    }
    mine.push(...trendItems(p, period));
    if (mine.length) items.push(...mine);
    else steady.push(p.name);
  }
  items.sort((a, b) => RANK[a.severity] - RANK[b.severity] || a.projectName.localeCompare(b.projectName));
  const attention = new Set(items.filter((i) => i.severity === 'critical' || i.severity === 'warning').map((i) => i.projectId));
  const monitored = projects.length - unmonitored.length;
  let headline: string;
  if (!monitored) headline = 'Connect a data source to start getting a useful digest.';
  else if (attention.size) headline = `${attention.size} of ${monitored} project${monitored === 1 ? '' : 's'} need${attention.size === 1 ? 's' : ''} a look.`;
  else if (items.length) headline = `All ${monitored} monitored project${monitored === 1 ? ' is' : 's are'} healthy — and there's good news.`;
  else headline = `All ${monitored} monitored project${monitored === 1 ? ' is' : 's are'} steady. Nothing needs you ${period === 'daily' ? 'today' : 'this week'}.`;
  return {
    period, generatedAt: now.toISOString(), headline, items, steady, unmonitored,
    counts: { projects: projects.length, needsAttention: attention.size },
  };
}

const ICON: Record<Severity, string> = { critical: '🔴', warning: '🟠', good: '🟢', info: '🔵' };

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function digestSubject(d: Digest): string {
  const prefix = d.period === 'daily' ? 'Stackduck daily' : 'Stackduck weekly';
  return `${prefix}: ${d.headline}`;
}

/** Plain text — used for email text parts and chat channels. */
export function renderDigestText(d: Digest, appUrl: string): string {
  const lines = [d.headline, ''];
  let last = '';
  for (const i of d.items) {
    if (i.projectName !== last) {
      lines.push(`${i.projectName}`);
      last = i.projectName;
    }
    lines.push(`  ${ICON[i.severity]} ${i.text}`);
  }
  if (d.steady.length) lines.push('', `Steady: ${d.steady.join(', ')}`);
  if (d.unmonitored.length) lines.push(`Not connected yet: ${d.unmonitored.join(', ')}`);
  if (appUrl) lines.push('', `Open your portfolio: ${appUrl}/portfolio`);
  return lines.join('\n');
}

export function renderDigestHtml(d: Digest, appUrl: string): string {
  const groups = new Map<string, DigestItem[]>();
  for (const i of d.items) groups.set(i.projectId, [...(groups.get(i.projectId) ?? []), i]);
  const color: Record<Severity, string> = { critical: '#d92d20', warning: '#dc6803', good: '#079455', info: '#1570ef' };
  const projectBlocks = [...groups.values()].map((list) => {
    const first = list[0]!;
    const link = appUrl ? `<a href="${esc(appUrl)}/projects/${esc(first.projectId)}" style="color:#101828;text-decoration:none">${esc(first.projectName)}</a>` : esc(first.projectName);
    const rows = list.map((i) => `<tr><td style="padding:4px 8px 4px 0;vertical-align:top"><span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${color[i.severity]}"></span></td><td style="padding:4px 0;font-size:14px;line-height:20px;color:#344054">${esc(i.text)}</td></tr>`).join('');
    return `<div style="margin:0 0 20px"><p style="margin:0 0 6px;font-size:15px;font-weight:600">${link}</p><table role="presentation" cellpadding="0" cellspacing="0">${rows}</table></div>`;
  }).join('');
  const footer = [
    d.steady.length ? `<p style="margin:0 0 6px;font-size:13px;color:#667085"><strong>Steady:</strong> ${esc(d.steady.join(', '))}</p>` : '',
    d.unmonitored.length ? `<p style="margin:0 0 6px;font-size:13px;color:#667085"><strong>Not connected yet:</strong> ${esc(d.unmonitored.join(', '))}</p>` : '',
  ].join('');
  const cta = appUrl ? `<p style="margin:24px 0 0"><a href="${esc(appUrl)}/portfolio" style="display:inline-block;background:#101828;color:#fff;padding:10px 16px;border-radius:8px;font-size:14px;text-decoration:none">Open your portfolio</a></p>` : '';
  const manage = appUrl ? `<p style="margin:24px 0 0;font-size:12px;color:#98a2b3">You get this because digests are on for your account. <a href="${esc(appUrl)}/account" style="color:#98a2b3">Change how often, or turn it off</a>.</p>` : '';
  return `<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#101828">`
    + `<p style="margin:0 0 4px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#667085">${d.period === 'daily' ? 'Daily digest' : 'Weekly digest'}</p>`
    + `<h1 style="margin:0 0 20px;font-size:20px;line-height:28px">${esc(d.headline)}</h1>`
    + projectBlocks + footer + cta + manage + `</div>`;
}
