import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AlertsService } from '../alerts/alerts.service';
import { ConnectorsRegistry } from '../connectors/connectors-registry.service';
import { Connector } from '../entities/connector.entity';
import { MetricsService } from '../metrics/metrics.service';
import { Project } from '../entities/project.entity';
import { DigestService } from '../insights/digest.service';
import { PlanService, monitoredProjectIds, type PlanLimits } from '../billing/plan.service';

/**
 * Scheduled jobs (@nestjs/schedule):
 * - Provider polling: checked every 5 min, each connector on its plan cadence (D7, D40)
 * - Stripe reconciliation every 24h (D23)
 * - Alert evaluation every 5 min (Alerting Model §3)
 * - Digest sweep hourly, sending at each user's local hour
 */
@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  constructor(
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Connector) private readonly connectors: Repository<Connector>,
    private readonly registry: ConnectorsRegistry,
    private readonly metrics: MetricsService,
    private readonly alerts: AlertsService,
    private readonly digests: DigestService,
    private readonly plans: PlanService,
  ) {}

  private async activeProjects(): Promise<Array<{ id: string; ownerId: string; createdAt?: Date }>> {
    return this.projects.find({
      where: { status: In(['active', 'paused']) },
      select: { id: true, ownerId: true, createdAt: true },
    });
  }

  /**
   * Drops projects beyond each owner's plan count (Free: the 3 oldest keep
   * refreshing). Nothing is deleted; the rest resume on upgrade.
   */
  private async withinPlan<T extends { id: string; ownerId: string; createdAt?: Date }>(projects: T[], limits: Map<string, PlanLimits>): Promise<T[]> {
    const byOwner = new Map<string, T[]>();
    for (const p of projects) byOwner.set(p.ownerId, [...(byOwner.get(p.ownerId) ?? []), p]);
    const keep = new Set<string>();
    for (const [ownerId, owned] of byOwner) {
      if (!limits.has(ownerId)) limits.set(ownerId, await this.plans.limitsFor(ownerId));
      for (const id of monitoredProjectIds(owned, limits.get(ownerId)!.maxProjects)) keep.add(id);
    }
    return projects.filter((p) => keep.has(p.id));
  }

  /**
   * Polls connectors of `types`. With `respectInterval`, a connector is only
   * polled once its interval has elapsed: the owner's plan sets the floor
   * (Free hourly, Pro 5 min), and a longer per-connector setting wins.
   */
  private async pollTypes(types: Connector['type'][], respectInterval = false, now = new Date()) {
    const limits = new Map<string, PlanLimits>();
    const all = await this.activeProjects();
    const projects = await this.withinPlan(all, limits);
    if (!all.length) return { polled: 0, failed: 0, skipped: 0 };
    let polled = 0;
    let failed = 0;
    let skipped = 0;
    for (const { id: projectId, ownerId } of projects) {
      const conns = await this.connectors.find({ where: { projectId } });
      for (const conn of conns.filter((c) => types.includes(c.type))) {
        if (respectInterval) {
          const every = Math.max(limits.get(ownerId)!.pollMinutes, conn.pollIntervalMinutes ?? 0);
          // One minute of slack so a 5-minute cadence doesn't drift to 10.
          if (conn.lastFetchedAt && now.getTime() - conn.lastFetchedAt.getTime() < (every - 1) * 60_000) {
            skipped += 1;
            continue;
          }
        }
        try {
          const events = await this.registry.pollConnector(conn);
          if (events.length) await this.metrics.writeEvents(events);
          await this.registry.markFetched(conn.id, true);
          polled += 1;
        } catch (e) {
          this.logger.warn(`poll failed ${projectId}/${conn.id}: ${(e as Error).message}`);
          await this.registry.markFetched(conn.id, false);
          failed += 1;
        }
      }
    }
    return { polled, failed, skipped };
  }

  /** Every 5 minutes; each connector is polled on its owner's plan cadence. */
  @Cron('*/5 * * * *')
  async pollProviders() {
    const r = await this.pollTypes(['firebase', 'supabase', 'sentry', 'github-actions', 'posthog', 'betterstack', 'vercel'], true);
    this.logger.log(`provider poll: ${r.polled} ok, ${r.failed} failed`);
  }

  @Cron('0 2 * * *')
  async reconcileStripe() {
    const r = await this.pollTypes(['stripe']);
    this.logger.log(`stripe reconcile: ${r.polled} ok, ${r.failed} failed`);
  }

  @Cron('*/5 * * * *')
  async evaluateAlerts() {
    const r = await this.alerts.evaluateAll();
    if (r.triggered) this.logger.log(`alerts: ${r.evaluated} evaluated, ${r.triggered} triggered`);
  }

  /** Hourly: fold recent raw points into daily rollups so history outlives raw retention. */
  @Cron('10 * * * *')
  async rollupDaily(now = new Date()) {
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 2 * 86_400_000);
    await this.metrics.rollup(since);
    return { since: since.toISOString() };
  }

  /** Hourly: each user gets their digest at their own local hour (see insights/schedule.ts). */
  @Cron('2 * * * *')
  async sendDigests() {
    const r = await this.digests.sendDue();
    if (r.sent || r.failed) this.logger.log(`digests: ${r.sent} sent, ${r.failed} failed`);
    return r;
  }
}
