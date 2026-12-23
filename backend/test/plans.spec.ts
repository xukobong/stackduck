import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { PlanService, PLAN_LIMITS, monitoredProjectIds } from '../src/billing/plan.service';
import { ProjectsService } from '../src/projects/projects.service';
import { AlertsService } from '../src/alerts/alerts.service';
import { AlertsController } from '../src/alerts/alerts.controller';
import { MailerService } from '../src/common/mailer.service';
import { JobsService } from '../src/jobs/jobs.service';
import { BillingController } from '../src/billing/billing.controller';

describe('plans', () => {
  it('gives everyone Pro when billing is not configured (self-hosted)', async () => {
    const plans = new PlanService(new ConfigService({ BILLING_ENFORCED: 'true' }));
    expect(plans.billingEnforced).toBe(false);
    expect(await plans.planFor('u')).toBe('pro');
  });

  it('tells the public catalog whether billing is enforced', () => {
    const bachs = { configured: true, productFor: () => '' } as any;
    const plans = new PlanService(new ConfigService({ BACHS_API_KEY: 'k' }), bachs);
    const controller = new BillingController({} as any, new ConfigService({}), {} as any, plans, bachs);
    expect(controller.plans().billingEnforced).toBe(false);
  });

  it('keeps early access free until BILLING_ENFORCED is set', async () => {
    const plans = new PlanService(new ConfigService({ BACHS_API_KEY: 'k' }), {} as any);
    expect(plans.billingEnforced).toBe(false);
    expect((await plans.limitsFor('u')).historyDays).toBe(365);
  });

  it('gives Pro only while a Bachs subscription keeps access', async () => {
    const sub = { activeSubscription: jest.fn(async (id: string) => (id === 'paid' ? { status: 'active' } : null)) } as any;
    const plans = new PlanService(new ConfigService({ BACHS_API_KEY: 'k', BILLING_ENFORCED: 'true' }), sub);
    expect(plans.billingEnforced).toBe(true);
    expect(await plans.planFor('paid')).toBe('pro');
    expect(await plans.planFor('unpaid')).toBe('free');
    sub.activeSubscription.mockRejectedValueOnce(new Error('db down'));
    expect(await plans.planFor('paid')).toBe('free');
  });

  it('hides a plan whose Bachs product is not set', () => {
    const bachs = { configured: true, productFor: (p: string) => (p === 'monthly' ? 'prod_m' : '') } as any;
    const plans = new PlanService(new ConfigService({}), bachs);
    const controller = new BillingController({} as any, new ConfigService({}), {} as any, plans, bachs);
    expect(controller.plans().plans.map((p) => p.offered)).toEqual([true, false]);
    expect(JSON.stringify(controller.plans())).not.toContain('prod_m');
  });

  it('makes Pro strictly better than Free', () => {
    expect(PLAN_LIMITS.pro.pollMinutes).toBeLessThan(PLAN_LIMITS.free.pollMinutes);
    expect(PLAN_LIMITS.pro.historyDays).toBeGreaterThan(PLAN_LIMITS.free.historyDays);
    expect(PLAN_LIMITS.free.maxProjects).toBe(3);
    expect(PLAN_LIMITS.pro.maxProjects).toBeNull();
    expect(PLAN_LIMITS.free.alertChannels).toEqual(['email']);
    expect(PLAN_LIMITS.pro.alertChannels).toEqual(expect.arrayContaining(PLAN_LIMITS.free.alertChannels));
  });

  it('monitors the oldest projects first when a plan caps the count', () => {
    const at = (d: number) => new Date(Date.UTC(2026, 0, d));
    const projects = [{ id: 'd', createdAt: at(4) }, { id: 'a', createdAt: at(1) }, { id: 'c', createdAt: at(3) }, { id: 'b', createdAt: at(2) }];
    expect([...monitoredProjectIds(projects, 3)].sort()).toEqual(['a', 'b', 'c']);
    expect(monitoredProjectIds(projects, null).size).toBe(4);
  });
});

describe('plan-aware polling', () => {
  const now = new Date('2026-11-30T12:00:00Z');
  const mins = (m: number) => new Date(now.getTime() - m * 60_000);

  function setup(plan: 'free' | 'pro', conns: any[]) {
    const registry = { pollConnector: jest.fn(async () => []), markFetched: jest.fn() };
    const jobs = new JobsService(
      { find: async () => [{ id: 'p', ownerId: 'o' }] } as any,
      { find: async () => conns } as any,
      registry as any, { writeEvents: jest.fn() } as any, {} as any, {} as any,
      { limitsFor: async () => PLAN_LIMITS[plan] } as any,
    );
    return { jobs, registry };
  }

  it('polls Pro connectors every 5 minutes and Free ones hourly', async () => {
    const conns = [
      { id: 'a', type: 'vercel', lastFetchedAt: mins(6) },
      { id: 'b', type: 'vercel', lastFetchedAt: mins(2) },
      { id: 'c', type: 'vercel', lastFetchedAt: null },
    ];
    const pro = setup('pro', conns);
    expect(await (pro.jobs as any).pollTypes(['vercel'], true, now)).toEqual({ polled: 2, failed: 0, skipped: 1 });
    const free = setup('free', conns);
    expect(await (free.jobs as any).pollTypes(['vercel'], true, now)).toEqual({ polled: 1, failed: 0, skipped: 2 });
  });

  it('lets a longer per-connector interval slow polling down, never speed it up', async () => {
    const { jobs } = setup('pro', [{ id: 'a', type: 'vercel', lastFetchedAt: mins(20), pollIntervalMinutes: 60 }]);
    expect((await (jobs as any).pollTypes(['vercel'], true, now)).skipped).toBe(1);
  });
});

describe('free plan limits', () => {
  const plans = (plan: 'free' | 'pro') => ({ limitsFor: async () => ({ plan, ...PLAN_LIMITS[plan] }) }) as any;

  function projectsService(plan: 'free' | 'pro', liveCount: number) {
    const repo = {
      count: jest.fn(async () => liveCount),
      create: (x: any) => x,
      save: jest.fn(async (x: any) => ({ id: 'new', ...x })),
      update: jest.fn(),
      findOneOrFail: async () => ({ id: 'p' }),
    };
    const service = new ProjectsService(repo as any, {} as any, {} as any, {} as any, {} as any, {} as any, {} as any, { event: () => {} } as any, {} as any, plans(plan));
    return { service, repo };
  }

  it('stops Free at 3 active projects and lets Pro keep going', async () => {
    await expect(projectsService('free', 3).service.create('o', { name: 'Fourth' })).rejects.toMatchObject({ status: 403 });
    expect((await projectsService('free', 2).service.create('o', { name: 'Third' })).name).toBe('Third');
    expect((await projectsService('pro', 40).service.create('o', { name: 'Many' })).name).toBe('Many');
  });

  it('counts un-archiving a project against the limit', async () => {
    const { service, repo } = projectsService('free', 3);
    await expect(service.update({ id: 'p', ownerId: 'o', status: 'archived' } as any, { status: 'active' })).rejects.toMatchObject({ status: 403 });
    expect(repo.update).not.toHaveBeenCalled();
  });

  it('only polls the 3 oldest projects of a Free owner', async () => {
    const at = (d: number) => new Date(Date.UTC(2026, 0, d));
    const projects = [1, 2, 3, 4, 5].map((d) => ({ id: `p${d}`, ownerId: 'o', createdAt: at(d) }));
    const registry = { pollConnector: jest.fn(async () => []), markFetched: jest.fn() };
    const connectors = { find: jest.fn(async ({ where }: any) => [{ id: `c-${where.projectId}`, type: 'stripe', projectId: where.projectId }]) };
    const jobs = new JobsService({ find: async () => projects } as any, connectors as any, registry as any, { writeEvents: jest.fn() } as any, {} as any, {} as any, plans('free'));
    expect((await (jobs as any).pollTypes(['stripe'])).polled).toBe(3);
    expect(connectors.find.mock.calls.map((c: any) => c[0].where.projectId)).toEqual(['p1', 'p2', 'p3']);
  });

  it('keeps Slack, Discord, Telegram and webhook alerts for Pro', async () => {
    const controller = (plan: 'free' | 'pro') => new AlertsController(
      { owned: async () => ({ id: 'p', name: 'P' }) } as any,
      { create: async (_: string, dto: any) => dto } as any,
      {} as any,
      plans(plan),
    );
    const rule = { metricType: 'revenue', key: 'k', condition: 'above', threshold: 1, channel: 'slack', channelTarget: 'https://hooks.slack.com/x' } as any;
    await expect(controller('free').create({ user: { userId: 'o' } }, 'p', rule)).rejects.toMatchObject({ status: 403 });
    expect((await controller('free').create({ user: { userId: 'o' } }, 'p', { ...rule, channel: 'email', channelTarget: 'a@b.co' })).rule.channel).toBe('email');
    expect((await controller('pro').create({ user: { userId: 'o' } }, 'p', rule)).rule.channel).toBe('slack');
  });

  it('sends a Free owner\'s leftover Slack alert to their email instead', async () => {
    const config = new ConfigService({ RESEND_API_KEY: '' });
    const mailer = new MailerService(config);
    const send = jest.spyOn(mailer, 'send').mockResolvedValue(undefined as any);
    const alerts = new AlertsService(
      {} as any, {} as any, mailer, config, {} as any,
      { findOne: async () => ({ id: 'p', ownerId: 'o', name: 'Tabmeet' }) } as any,
      plans('free'),
      { findOne: async () => ({ id: 'o', email: 'owner@example.com' }) } as any,
    );
    await (alerts as any).deliver({ id: 'r', projectId: 'p', channel: 'slack', channelTarget: 'https://hooks.slack.com/x', key: 'k', condition: 'above', threshold: 1, windowMinutes: 5 }, 2);
    expect(send).toHaveBeenCalledWith('owner@example.com', expect.any(String), expect.any(String));
  });
});
