import { Body, Controller, Get, Header, Param, Put, Req, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Throttle } from '@nestjs/throttler';
import { IsArray, IsBoolean, IsOptional, IsString } from 'class-validator';
import { randomBytes } from 'node:crypto';
import { In, IsNull, Not, Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlanService } from '../billing/plan.service';
import { err } from '../common/errors';
import { AlertRule } from '../entities/alert-rule.entity';
import { Project } from '../entities/project.entity';
import { InsightsService } from '../insights/insights.service';
import { humanKeyLabel } from '../insights/labels';
import { MetricsService } from '../metrics/metrics.service';

class ShareDto {
  @IsBoolean() enabled!: boolean;
  /** "metricType/key" entries to show publicly (Pro). */
  @IsOptional() @IsArray() @IsString({ each: true }) metrics?: string[];
  /** Hide the "Made with Stackduck" badge (Pro). */
  @IsOptional() @IsBoolean() hideBadge?: boolean;
}

const UPTIME_KEYS = ['availability_percent', 'status', 'up'];

/** "Tabmeet!" → "tabmeet-7k2p9xq4" — readable, unguessable, never reused. */
function makeSlug(name: string): string {
  const base = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32) || 'project';
  return `${base}-${randomBytes(5).toString('hex').slice(0, 8)}`;
}

/** Owner side: turn the public page on/off and choose what it shows. */
@Controller('v1/projects/:projectId/share')
@UseGuards(JwtAuthGuard)
export class SharingController {
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    private readonly plans: PlanService,
  ) {}

  @Put()
  async update(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string, @Body() dto: ShareDto) {
    const p = await this.projects.findOne({ where: { id: projectId } });
    if (!p || p.ownerId !== req.user.userId) return err(404, 'not_found', 'Project not found.');
    if (!dto.enabled) {
      await this.projects.update({ id: projectId }, { publicSlug: null, publicMetrics: [], publicHideBadge: false });
      return { publicSlug: null, publicMetrics: [], publicHideBadge: false };
    }
    const metrics = [...new Set((dto.metrics ?? []).filter((m) => /^[a-z_]+\/[A-Za-z0-9_.:-]{1,100}$/.test(m)))].slice(0, 6);
    const limits = await this.plans.limitsFor(req.user.userId);
    if (metrics.length && !limits.publicMetrics) {
      return err(403, 'plan_limit', 'Showing metrics on your public page is part of Pro. The status page itself is free.');
    }
    if (dto.hideBadge && !limits.hideBadge) {
      return err(403, 'plan_limit', 'Removing the Stackduck badge is part of Pro.');
    }
    const hideBadge = dto.hideBadge ?? p.publicHideBadge ?? false;
    let slug = p.publicSlug;
    for (let attempt = 0; !slug && attempt < 5; attempt += 1) {
      const candidate = makeSlug(p.name);
      if (!(await this.projects.exists({ where: { publicSlug: candidate } }))) slug = candidate;
    }
    if (!slug) return err(500, 'internal', 'Couldn’t create a public address. Try again.');
    await this.projects.update({ id: projectId }, { publicSlug: slug, publicMetrics: metrics, publicHideBadge: hideBadge });
    return { publicSlug: slug, publicMetrics: metrics, publicHideBadge: hideBadge };
  }
}

/**
 * Public, unauthenticated status page data. Deliberately narrow: no connector
 * types or errors, no alert rules or thresholds, no owner details.
 */
@Controller('v1/public')
export class PublicStatusController {
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    private readonly metrics: MetricsService,
    private readonly insights: InsightsService,
    private readonly plans: PlanService,
  ) {}

  @Get(':slug')
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  @Header('Cache-Control', 'public, max-age=60')
  async status(@Param('slug') slug: string) {
    if (!/^[a-z0-9-]{3,48}$/.test(slug)) return err(404, 'not_found', 'This status page doesn’t exist.');
    const p = await this.projects.findOne({ where: { publicSlug: slug, status: In(['active', 'paused']) } });
    if (!p) return err(404, 'not_found', 'This status page doesn’t exist.');
    const limits = await this.plans.limitsFor(p.ownerId);
    const now = new Date();
    const [firing, latest, trends] = await Promise.all([
      this.rules.count({ where: { projectId: p.id, status: 'active', triggeredAt: Not(IsNull()) } }),
      this.metrics.latestPerKey(p.id, 50),
      this.insights.trendsForProject(p.id, now),
    ]);
    const uptimeKey = latest.find((m) => m.metricType === 'uptime_metrics' || UPTIME_KEYS.includes(m.key));
    const freshest = latest.reduce<Date | null>((a, m) => (!a || new Date(m.at) > a ? new Date(m.at) : a), null);
    const stale = !freshest || now.getTime() - freshest.getTime() > 24 * 3_600_000;

    let uptimeDays: Array<{ date: string; value: number | null }> = [];
    if (uptimeKey) {
      const from = new Date(now.getTime() - 29 * 86_400_000);
      const [raw, rolled] = await Promise.all([
        this.metrics.dailySeries(p.id, uptimeKey.metricType, uptimeKey.key, from, now),
        this.metrics.dailyRollups(p.id, uptimeKey.metricType, uptimeKey.key, from, now),
      ]);
      const byDay = new Map<string, number>();
      // A day's worst reading is what matters for a status page.
      for (const r of rolled) if (r.min !== null && r.min !== undefined) byDay.set(r.date, r.min);
      for (const r of raw) byDay.set(r.date, r.min);
      uptimeDays = Array.from({ length: 30 }, (_, i) => {
        const d = new Date(now.getTime() - (29 - i) * 86_400_000).toISOString().slice(0, 10);
        return { date: d, value: byDay.has(d) ? byDay.get(d)! : null };
      });
    }
    const currentUp = uptimeKey ? Number(uptimeKey.value) : null;
    const state = stale ? 'unknown' : currentUp !== null && currentUp <= 0 ? 'down' : firing ? 'degraded' : 'operational';

    const shown = limits.publicMetrics ? p.publicMetrics : [];
    const metrics = shown.flatMap((id) => {
      const [metricType, ...rest] = id.split('/');
      const key = rest.join('/');
      const l = latest.find((m) => m.metricType === metricType && m.key === key);
      if (!l) return [];
      const t = trends.find((x) => x.metricType === metricType && x.key === key);
      // Counters read as a weekly total; a single increment would misrepresent the project.
      const weekly = t?.aggregation === 'sum' && t.wow.current !== null;
      return [{
        label: weekly ? `${humanKeyLabel(key)}, last 7 days` : humanKeyLabel(key), metricType, key,
        value: weekly ? t!.wow.current! : Number(l.value), currency: l.currency,
        spark: t?.spark ?? [], deltaPct: t?.wow.deltaPct ?? null, polarity: t?.polarity ?? 'higher_is_better',
      }];
    });

    return {
      name: p.name,
      description: p.description ?? null,
      liveUrl: p.liveUrl ?? null,
      state,
      updatedAt: freshest?.toISOString() ?? null,
      uptime: uptimeKey ? { current: currentUp, days: uptimeDays } : null,
      metrics,
      // On by default for everyone; only a Pro owner who opted out hides it.
      badge: !(limits.hideBadge && p.publicHideBadge),
    };
  }
}
