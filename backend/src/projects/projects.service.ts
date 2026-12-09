import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { AuditService } from '../common/audit.service';
import { err } from '../common/errors';
import { projectHomeStatus } from '../common/types';
import { AlertFiring } from '../entities/alert-firing.entity';
import { AlertRule } from '../entities/alert-rule.entity';
import { Connector } from '../entities/connector.entity';
import { MetricPoint } from '../entities/metric-point.entity';
import { Project } from '../entities/project.entity';
import { InsightsService } from '../insights/insights.service';
import type { KeyTrend } from '../insights/trends';
import { HISTORY_DAYS, dailyHistory } from '../insights/history';
import { MetricsService } from '../metrics/metrics.service';
import { PlanService, monitoredProjectIds, projectLimitMessage } from '../billing/plan.service';
import { suggestConnectors } from './suggestions';
import { SuggestionsService } from './suggestions.service';

export const PROJECT_STATUSES = ['active', 'paused', 'archived'] as const;
const EDITABLE = ['name', 'description', 'stackTags', 'repoUrl', 'liveUrl', 'environment', 'notes', 'status'] as const;

/** Card-sized view of a trend: sparkline, weekly change, and any unusual move. */
function cardTrend(t: KeyTrend) {
  return { metricType: t.metricType, key: t.key, spark: t.spark, deltaPct: t.wow.deltaPct, polarity: t.polarity, anomaly: t.anomaly };
}

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Connector) private readonly connectors: Repository<Connector>,
    @InjectRepository(MetricPoint) private readonly points: Repository<MetricPoint>,
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    @InjectRepository(AlertFiring) private readonly firings: Repository<AlertFiring>,
    private readonly metrics: MetricsService,
    private readonly insights: InsightsService,
    private readonly audit: AuditService,
    private readonly suggestionsSource: SuggestionsService,
    private readonly plans: PlanService,
  ) {}

  /** Refuses a new (or un-archived) project once the plan's project count is reached. */
  private async assertRoomFor(ownerId: string): Promise<void> {
    const { maxProjects } = await this.plans.limitsFor(ownerId);
    if (maxProjects === null) return;
    const count = await this.projects.count({ where: { ownerId, status: In(['active', 'paused']) } });
    if (count >= maxProjects) err(403, 'plan_limit', projectLimitMessage(maxProjects));
  }

  async create(ownerId: string, dto: Partial<Pick<Project, 'name' | 'description' | 'stackTags' | 'repoUrl' | 'liveUrl' | 'environment' | 'notes'>>) {
    if (!dto.name?.trim()) return err(400, 'invalid_argument', 'Project "name" is required.');
    await this.assertRoomFor(ownerId);
    const p = await this.projects.save(this.projects.create({
      ownerId, name: dto.name.trim(), status: 'active', description: dto.description, stackTags: dto.stackTags ?? [],
      repoUrl: dto.repoUrl, liveUrl: dto.liveUrl, environment: dto.environment, notes: dto.notes,
    }));
    this.audit.event('project.created', { project_id: p.id, owner_id: p.ownerId });
    return p;
  }

  /**
   * Portfolio summaries — status, key metrics, sparklines, anomalies — for any
   * number of projects in six queries, not six per project.
   */
  async summaries(projects: Project[], now = new Date()) {
    const ids = projects.map((p) => p.id);
    if (!ids.length) return [];
    const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - (HISTORY_DAYS - 1) * 86_400_000);
    const [conns, breached, latest, trends, dataDays, firings] = await Promise.all([
      this.connectors.find({ where: { projectId: In(ids) }, select: { projectId: true, status: true } }),
      this.rules.find({ where: { projectId: In(ids), status: 'active', triggeredAt: Not(IsNull()) }, select: { projectId: true } }),
      this.metrics.latestPerKeyForProjects(ids, 10),
      this.insights.trendsForProjects(ids, now),
      this.points.query(
        `SELECT DISTINCT project_id AS "projectId", to_char(date_trunc('day', "timestamp" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "day"
           FROM metric_points WHERE project_id = ANY($1::uuid[]) AND "timestamp" >= $2`,
        [ids, from.toISOString()],
      ) as Promise<Array<{ projectId: string; day: string }>>,
      this.firings.find({
        where: [
          { projectId: In(ids), resolvedAt: IsNull() },
          { projectId: In(ids), resolvedAt: MoreThanOrEqual(from) },
        ],
        select: { projectId: true, firedAt: true, resolvedAt: true },
      }),
    ]);
    const daysFor = new Map<string, Set<string>>();
    for (const r of dataDays) {
      if (!daysFor.has(r.projectId)) daysFor.set(r.projectId, new Set());
      daysFor.get(r.projectId)!.add(r.day);
    }
    const breachedIds = new Set(breached.map((r) => r.projectId));
    return projects.map((project) => {
      const connectorStatuses = conns.filter((c) => c.projectId === project.id).map((c) => c.status);
      const keyMetrics = (latest.get(project.id) ?? []).slice(0, 3).map((m) => ({
        metricType: m.metricType, key: m.key, value: Number(m.value), currency: m.currency, at: m.at,
      }));
      const projectTrends = trends.get(project.id) ?? [];
      const trendFor = (m: { metricType: string; key: string }) => projectTrends.find((t) => t.metricType === m.metricType && t.key === m.key);
      return {
        project,
        connectorStatuses,
        keyMetrics,
        homeStatus: projectHomeStatus({ hasTriggeredUnresolvedAlert: breachedIds.has(project.id), connectorStatuses }),
        trends: keyMetrics.map(trendFor).filter((t): t is KeyTrend => !!t).map(cardTrend),
        anomalies: projectTrends.filter((t) => t.anomaly).map((t) => ({ metricType: t.metricType, key: t.key, ...t.anomaly! })),
        history: dailyHistory(daysFor.get(project.id) ?? new Set(), firings.filter((f) => f.projectId === project.id), now),
      };
    });
  }

  async list(ownerId: string, status?: string) {
    const where: Record<string, unknown> = { ownerId };
    if (status && (PROJECT_STATUSES as readonly string[]).includes(status)) where['status'] = status;
    const rows = await this.projects.find({ where, order: { updatedAt: 'DESC' } });
    const summaries = await this.summaries(rows);
    // Projects past the plan's count stay visible but stop refreshing.
    const { maxProjects } = await this.plans.limitsFor(ownerId);
    if (maxProjects === null) return summaries;
    const live = await this.projects.find({ where: { ownerId, status: In(['active', 'paused']) }, select: { id: true, createdAt: true } });
    const monitored = monitoredProjectIds(live, maxProjects);
    return summaries.map((s) => ({ ...s, outsidePlan: s.project.status !== 'archived' && !monitored.has(s.project.id) }));
  }

  async update(project: Project, dto: Record<string, unknown>) {
    const patch: Record<string, unknown> = {};
    for (const f of EDITABLE) {
      if (!(f in dto)) continue;
      const v = dto[f];
      if (f === 'name' && v !== null && (typeof v !== 'string' || !v.trim())) return err(400, 'invalid_argument', 'Project "name" must not be blank.');
      if (f === 'status' && !(PROJECT_STATUSES as readonly string[]).includes(v as string)) return err(400, 'invalid_argument', 'Invalid status.');
      patch[f] = v === null ? null : f === 'name' ? (v as string).trim() : v;
    }
    if (project.status === 'archived' && (patch.status === 'active' || patch.status === 'paused')) {
      await this.assertRoomFor(project.ownerId);
    }
    await this.projects.update({ id: project.id }, patch);
    return this.projects.findOneOrFail({ where: { id: project.id } });
  }

  /** Soft-archive per D8 (ingest stops); `forever` deletes everything. */
  async remove(project: Project, forever: boolean) {
    const conns = await this.connectors.find({ where: { projectId: project.id } });
    if (forever) {
      // Connectors and alert rules cascade off the project FK; metric points
      // carry no FK (hypertable), so they go first, explicitly.
      await this.points.delete({ projectId: project.id });
      await this.projects.delete({ id: project.id });
      this.audit.event('project.deleted', { project_id: project.id, owner_id: project.ownerId, disabled_connectors: conns.length, forever: true });
      return { ok: true, deletedConnectors: conns.length };
    }
    await this.projects.update({ id: project.id }, { status: 'archived' });
    if (conns.length) await this.connectors.update({ projectId: project.id }, { status: 'error' });
    this.audit.event('project.deleted', { project_id: project.id, owner_id: project.ownerId, disabled_connectors: conns.length });
    return { project: { ...project, status: 'archived' as const }, disabledConnectors: conns.length, note: 'Ingest URLs now return 410 Gone.' };
  }

  async suggestions(userId: string, project: Project) {
    const [conns, repo] = await Promise.all([
      this.connectors.find({ where: { projectId: project.id } }),
      this.suggestionsSource.repoSignals(userId, project.repoUrl),
    ]);
    return {
      suggestions: suggestConnectors({
        repo, stackTags: project.stackTags, liveUrl: project.liveUrl,
        connected: conns.filter((c) => c.status !== 'error').map((c) => c.type),
      }),
      repoChecked: repo !== null,
    };
  }
}
