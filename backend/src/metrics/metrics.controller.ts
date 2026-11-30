import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { err } from '../common/errors';
import { METRIC_TYPES } from '../common/types';
import { Project } from '../entities/project.entity';
import { MetricsService } from './metrics.service';
import { PlanService, PLAN_LIMITS } from '../billing/plan.service';

@Controller('v1/projects/:projectId/metrics')
@UseGuards(JwtAuthGuard)
export class MetricsController {
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    private readonly metrics: MetricsService,
    private readonly plans?: PlanService,
  ) {}

  /** Latest value per (metricType,key) — chart key discovery for the detail page. */
  @Get('metric-keys')
  async keys(
    @Req() req: { user: { userId: string } },
    @Param('projectId') projectId: string,
  ) {
    const p = await this.projects.findOne({ where: { id: projectId } });
    if (!p || p.ownerId !== req.user.userId) return err(404, 'not_found', 'Project not found.');
    const latest = await this.metrics.latestPerKey(projectId, 10);
    return {
      keys: latest.map((m) => ({
        metricType: m.metricType, key: m.key, value: Number(m.value), currency: m.currency,
        at: m.at instanceof Date ? m.at.toISOString() : m.at,
      })),
    };
  }

  /**
   * GET ?metricType=&key=[&from=&to=] — range limited by plan (Free 90 days,
   * Pro 1 year). Raw points cover the last 30 days; older days come from the
   * daily rollup table with an empty `points` array.
   */
  @Get()
  async series(
    @Req() req: { user: { userId: string } },
    @Param('projectId') projectId: string,
    @Query('metricType') metricType: string,
    @Query('key') key: string,
    @Query('from') from: string | undefined,
    @Query('to') to: string | undefined,
  ) {
    if (!metricType || !key) return err(400, 'invalid_argument', '"metricType" and "key" are required.');
    if (!(METRIC_TYPES as readonly string[]).includes(metricType)) {
      return err(400, 'invalid_argument', `"metricType" must be one of ${METRIC_TYPES.join(', ')}.`);
    }
    const p = await this.projects.findOne({ where: { id: projectId } });
    if (!p || p.ownerId !== req.user.userId) return err(404, 'not_found', 'Project not found.');
    const end = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
    const start = from ? new Date(`${from}T00:00:00.000Z`) : new Date(Date.now() - 29 * 86400000);
    const days = (end.getTime() - start.getTime()) / 86400000;
    const limits = this.plans ? await this.plans.limitsFor(req.user.userId) : { plan: 'free' as const, ...PLAN_LIMITS.free };
    if (Number.isNaN(days) || days < 0 || days > 366) {
      return err(400, 'invalid_argument', 'Date range must span 0–366 days (YYYY-MM-DD).');
    }
    if (days > limits.historyDays + 1) {
      return err(403, 'plan_limit', `Your plan includes ${limits.historyDays} days of history. Upgrade to Pro for a full year.`);
    }
    const [buckets, points, rollups] = await Promise.all([
      this.metrics.dailySeries(projectId, metricType, key, start, end),
      this.metrics.rawPoints(projectId, metricType, key, start, end),
      days > 28 ? this.metrics.dailyRollups(projectId, metricType, key, start, end) : Promise.resolve([]),
    ]);
    // Days whose raw points have aged out are filled from rollups.
    const rawDays = new Set(buckets.map((b) => b.date));
    const older = rollups.filter((r) => !rawDays.has(r.date)).map((r) => ({
      date: r.date, points: [] as Array<{ time: string; value: number; currency: string | null }>,
      dailyAggregate: { sum: r.sum, avg: r.count ? r.sum / r.count : r.sum, max: r.max ?? undefined, min: r.min ?? undefined, ...(r.last === null ? {} : { last: r.last }) },
    }));
    const isLast = points.some((pt) => pt.aggregation === 'last') || (!points.length && rollups.some((r) => r.aggregation === 'last'));
    return {
      // Counters ('sum') are best charted as daily totals; snapshots ('last') as readings.
      aggregation: isLast ? 'last' : 'sum',
      historyDays: limits.historyDays,
      buckets: [...older, ...buckets.map((b) => ({
        date: b.date,
        points: points
          .filter((pt) => pt.timestamp.toISOString().slice(0, 10) === b.date)
          .map((pt) => ({ time: pt.timestamp.toISOString(), value: pt.value, currency: typeof pt.metadata?.currency === 'string' ? pt.metadata.currency : null })),
        dailyAggregate: { sum: b.sum, avg: b.avg, max: b.max, min: b.min, last: b.last },
      }))].sort((a, b) => a.date.localeCompare(b.date)),
    };
  }
}
