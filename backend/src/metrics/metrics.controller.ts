import { Controller, Get, Param, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PLAN_LIMITS, PlanService } from '../billing/plan.service';
import { err } from '../common/errors';
import { METRIC_TYPES } from '../common/types';
import { ProjectAccess } from '../projects/project-access';
import { MetricsService } from './metrics.service';

type Req = { user: { userId: string } };

@Controller('v1/projects/:projectId/metrics')
@UseGuards(JwtAuthGuard)
export class MetricsController {
  constructor(
    private readonly access: ProjectAccess,
    private readonly metrics: MetricsService,
    private readonly plans?: PlanService,
  ) {}

  /** Latest value per (metricType,key) — chart key discovery for the detail page. */
  @Get('metric-keys')
  async keys(@Req() req: Req, @Param('projectId') projectId: string) {
    await this.access.owned(req.user.userId, projectId);
    const latest = await this.metrics.latestPerKey(projectId, 10);
    return {
      keys: latest.map((m) => ({
        metricType: m.metricType, key: m.key, value: Number(m.value), currency: m.currency,
        at: m.at instanceof Date ? m.at.toISOString() : m.at,
      })),
    };
  }

  /** GET ?metricType=&key=[&from=&to=] — range limited by plan (Free 90 days, Pro 1 year). */
  @Get()
  async series(
    @Req() req: Req,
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
    await this.access.owned(req.user.userId, projectId);
    const end = to ? new Date(`${to}T23:59:59.999Z`) : new Date();
    const start = from ? new Date(`${from}T00:00:00.000Z`) : new Date(Date.now() - 29 * 86400000);
    const days = (end.getTime() - start.getTime()) / 86400000;
    if (Number.isNaN(days) || days < 0 || days > 366) return err(400, 'invalid_argument', 'Date range must span 0–366 days (YYYY-MM-DD).');
    const limits = this.plans ? await this.plans.limitsFor(req.user.userId) : PLAN_LIMITS.free;
    if (days > limits.historyDays + 1) {
      return err(403, 'plan_limit', `Your plan includes ${limits.historyDays} days of history. Upgrade to Pro for a full year.`);
    }
    return { ...(await this.metrics.series(projectId, metricType, key, start, end)), historyDays: limits.historyDays };
  }
}
