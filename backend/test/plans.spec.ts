import 'reflect-metadata';
import { ConfigService } from '@nestjs/config';
import { PlanService, PLAN_LIMITS } from '../src/billing/plan.service';
import { JobsService } from '../src/jobs/jobs.service';

describe('plans', () => {
  it('gives everyone Pro when billing is not configured (self-hosted)', async () => {
    const plans = new PlanService(new ConfigService({ BILLING_ENFORCED: 'true' }));
    expect(plans.billingEnforced).toBe(false);
    expect(await plans.planFor('u')).toBe('pro');
  });

  it('keeps early access free until BILLING_ENFORCED is set', async () => {
    const plans = new PlanService(new ConfigService({ KELVIQ_SERVER_API_KEY: 'k' }));
    expect(plans.billingEnforced).toBe(false);
    expect((await plans.limitsFor('u')).historyDays).toBe(365);
  });

  it('makes Pro strictly better than Free', () => {
    expect(PLAN_LIMITS.pro.pollMinutes).toBeLessThan(PLAN_LIMITS.free.pollMinutes);
    expect(PLAN_LIMITS.pro.historyDays).toBeGreaterThan(PLAN_LIMITS.free.historyDays);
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

  it('polls Pro connectors every 5 minutes and Free ones every 30', async () => {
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
