import { PLAN_LIMITS } from '../src/billing/plan.service';
import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { MailerService } from '../src/common/mailer.service';
import { AlertsService } from '../src/alerts/alerts.service';
import { MetricsController } from '../src/metrics/metrics.controller';
import { MetricsService } from '../src/metrics/metrics.service';
import { ProjectsController } from '../src/projects/projects.controller';
import { ProjectsService } from '../src/projects/projects.service';
import { AlertRule } from '../src/entities/alert-rule.entity';
import { metricAggregation } from '../src/common/metric-aggregation';

describe('monitoring regressions', () => {
  const now = new Date('2026-10-09T12:00:00Z');
  const rule = () => Object.assign(new AlertRule(), {
    id: 'rule', projectId: 'project', metricType: 'error_metrics', key: 'failed_workflow_runs_24h',
    condition: 'above', threshold: 7, windowMinutes: 60, cooldownMinutes: 60,
    channel: 'webhook', channelTarget: 'https://example.com/hook',
  });
  let repo: any;
  let metrics: any;
  let alerts: AlertsService;
  let delivery: jest.SpyInstance;
  let firings: any;

  beforeEach(() => {
    repo = { update: jest.fn().mockResolvedValue({}), find: jest.fn().mockResolvedValue([]) };
    metrics = { windowAggregate: jest.fn().mockResolvedValue({ value: 5, sum: 10, last: 5, count: 2 }) };
    firings = { insert: jest.fn().mockResolvedValue({}), update: jest.fn().mockResolvedValue({}), findOne: jest.fn().mockResolvedValue(null) };
    alerts = new AlertsService(repo, metrics, new MailerService(new ConfigService({ RESEND_API_KEY: '' })), new ConfigService({ RESEND_API_KEY: '' }), firings, { findOne: jest.fn().mockResolvedValue({ name: 'Tabmeet' }) } as any);
    delivery = jest.spyOn(alerts as any, 'deliver').mockResolvedValue(undefined);
  });

  it('does not sum repeated rolling snapshots when evaluating thresholds', async () => {
    expect(await alerts.evaluateOne(rule(), now)).toBe(false);
    expect(delivery).not.toHaveBeenCalled();
    expect(metrics.windowAggregate.mock.calls[0][4]).toEqual(now);
  });

  it('records breach state and delivers the aggregated value', async () => {
    metrics.windowAggregate.mockResolvedValue({ value: 9, sum: 18, last: 9, count: 2 });
    expect(await alerts.evaluateOne(rule(), now)).toBe(true);
    expect(repo.update).toHaveBeenCalledWith({ id: 'rule' }, { triggeredAt: now });
    expect(delivery).toHaveBeenCalledWith(expect.any(AlertRule), 9);
    expect(repo.update).toHaveBeenCalledWith({ id: 'rule' }, { lastTriggeredAt: now });
  });

  it('tracks a current breach even when notification is in cooldown', async () => {
    const current = rule();
    current.lastTriggeredAt = now;
    metrics.windowAggregate.mockResolvedValue({ value: 9, count: 1 });
    expect(await alerts.evaluateOne(current, now)).toBe(false);
    expect(repo.update).toHaveBeenCalledWith({ id: 'rule' }, { triggeredAt: now });
    expect(delivery).not.toHaveBeenCalled();
  });

  it('clears breach state when the threshold resolves', async () => {
    const current = rule();
    current.triggeredAt = now;
    expect(await alerts.evaluateOne(current, now)).toBe(false);
    expect(repo.update).toHaveBeenCalledWith({ id: 'rule' }, { triggeredAt: null });
  });

  it('does not treat missing data as zero for below-threshold rules', async () => {
    const current = rule();
    current.condition = 'below';
    metrics.windowAggregate.mockResolvedValue({ value: 0, count: 0 });
    expect(await alerts.evaluateOne(current, now)).toBe(false);
    expect(repo.update).not.toHaveBeenCalled();
    expect(delivery).not.toHaveBeenCalled();
  });

  it('does not consume notification cooldown after a delivery failure', async () => {
    metrics.windowAggregate.mockResolvedValue({ value: 9, count: 1 });
    delivery.mockRejectedValue(new Error('delivery failed'));
    await expect(alerts.evaluateOne(rule(), now)).rejects.toThrow('delivery failed');
    expect(repo.update).not.toHaveBeenCalledWith({ id: 'rule' }, { lastTriggeredAt: now });
  });

  it('records a delivered firing and resolves it when the breach clears', async () => {
    metrics.windowAggregate.mockResolvedValue({ value: 9, count: 1 });
    expect(await alerts.evaluateOne(rule(), now)).toBe(true);
    expect(firings.insert).toHaveBeenCalledWith(expect.objectContaining({ ruleId: 'rule', value: 9, delivered: true, error: null, firedAt: now }));
    const breached = rule();
    breached.triggeredAt = now;
    metrics.windowAggregate.mockResolvedValue({ value: 1, count: 1 });
    await alerts.evaluateOne(breached, now);
    expect(firings.update).toHaveBeenCalledWith(expect.objectContaining({ ruleId: 'rule' }), { resolvedAt: now });
  });

  it('collapses repeated delivery failures into one history row', async () => {
    metrics.windowAggregate.mockResolvedValue({ value: 9, count: 1 });
    delivery.mockRejectedValue(new Error('hook down'));
    await expect(alerts.evaluateOne(rule(), now)).rejects.toThrow('hook down');
    expect(firings.insert).toHaveBeenCalledWith(expect.objectContaining({ delivered: false, error: 'hook down' }));
    firings.findOne.mockResolvedValue({ id: 'f1', attempts: 1 });
    await expect(alerts.evaluateOne(rule(), now)).rejects.toThrow('hook down');
    expect(firings.update).toHaveBeenCalledWith({ id: 'f1' }, { attempts: 2, error: 'hook down', value: 9 });
    expect(firings.insert).toHaveBeenCalledTimes(1);
  });

  it('keeps evaluating when the history table is unavailable', async () => {
    metrics.windowAggregate.mockResolvedValue({ value: 9, count: 1 });
    firings.insert.mockRejectedValue(new Error('no table'));
    expect(await alerts.evaluateOne(rule(), now)).toBe(true);
  });

  it('writes alert text people can read at a glance', () => {
    expect(alerts.alertText('Tabmeet', rule(), 12)).toBe('🔴 Tabmeet: Failed workflow runs, last 24 hours rose above 7 — now 12 (last 60 min).');
  });

  it('keeps gauges and rolling totals separate from event increments', () => {
    expect(metricAggregation('error_metrics', 'failed_workflow_runs_24h')).toBe('last');
    expect(metricAggregation('custom', 'events_24h')).toBe('last');
    expect(metricAggregation('uptime_metrics', 'latency')).toBe('last');
    expect(metricAggregation('user_metrics', 'signups')).toBe('sum');
  });

  it('uses explicit aggregation declared by an ingest event', async () => {
    const points: any = { create: jest.fn((row) => row), save: jest.fn() };
    await new MetricsService(points).writeEvents([{
      projectId: 'project', connectorId: 'connector', metricType: 'custom',
      key: 'queue_depth', value: 5, timestamp: now, aggregation: 'last',
    }]);
    expect(points.save.mock.calls[0][0][0].aggregation).toBe('last');
  });

  it('returns last in dailyAggregate including a legitimate zero', async () => {
    const metrics = Object.assign(Object.create(MetricsService.prototype), {
      dailySeries: async () => [{ date: '2026-10-09', sum: 5, avg: 2.5, min: 0, max: 5, last: 0 }],
      rawPoints: async () => [],
      dailyRollups: async () => [],
    });
    const controller = new MetricsController({ owned: async () => ({ ownerId: 'owner' }) } as any, metrics);
    const response = await controller.series({ user: { userId: 'owner' } }, 'project', 'custom', 'queue_depth', '2026-10-09', '2026-10-09');
    expect(response.buckets[0].dailyAggregate.last).toBe(0);
  });

  it('builds the portfolio with the same number of queries for 1 or 50 projects', async () => {
    const projects = Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, ownerId: 'owner' }));
    const calls = { connectors: 0, rules: 0, latest: 0, trends: 0, days: 0, firings: 0 };
    const service = new ProjectsService(
      { find: async () => projects } as any,
      { find: async () => { calls.connectors += 1; return []; } } as any,
      { query: async () => { calls.days += 1; return []; } } as any,
      { find: async () => { calls.rules += 1; return []; } } as any,
      { find: async () => { calls.firings += 1; return []; } } as any,
      { latestPerKeyForProjects: async () => { calls.latest += 1; return new Map(); } } as any,
      { trendsForProjects: async () => { calls.trends += 1; return new Map(); } } as any,
      {} as any, {} as any, { limitsFor: async () => PLAN_LIMITS.pro } as any,
    );
    expect(await service.list('owner')).toHaveLength(50);
    expect(calls).toEqual({ connectors: 1, rules: 1, latest: 1, trends: 1, days: 1, firings: 1 });
  });

  it('reports current breached rules as red in both project endpoints', async () => {
    const project = { id: 'project', ownerId: 'owner' };
    const service = new ProjectsService(
      { find: async () => [project] } as any,
      { find: async () => [{ projectId: 'project', status: 'connected' }] } as any,
      { query: async () => [] } as any,
      { find: async () => [{ projectId: 'project' }] } as any,
      { find: async () => [] } as any,
      { latestPerKeyForProjects: async () => new Map() } as any,
      { trendsForProjects: async () => new Map() } as any,
      {} as any, {} as any, { limitsFor: async () => PLAN_LIMITS.pro } as any,
    );
    const controller = new ProjectsController(service, { owned: async () => project } as any);
    expect((await controller.list({ user: { userId: 'owner' } })).projects[0].homeStatus).toBe('red');
    expect((await controller.getOne({ user: { userId: 'owner' } }, 'project'))!.homeStatus).toBe('red');
  });
});
