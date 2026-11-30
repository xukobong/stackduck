import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kelviq, environmentFromEnv } from '@kelviq/node-sdk';

export type Plan = 'free' | 'pro';

/** What each plan unlocks. One place, so the API, jobs, and pricing page agree. */
export const PLAN_LIMITS = {
  free: { pollMinutes: 30, historyDays: 90, chatDigest: false, publicMetrics: false, hideBadge: false },
  pro: { pollMinutes: 5, historyDays: 365, chatDigest: true, publicMetrics: true, hideBadge: true },
} as const;

export type PlanLimits = (typeof PLAN_LIMITS)[Plan];

/**
 * Resolves a user's plan.
 * - No billing configured (self-hosted) → everyone is Pro: no artificial limits.
 * - BILLING_ENFORCED unset → everyone is Pro ("free during early access").
 * - Otherwise Kelviq entitlements decide (feature KELVIQ_PRO_FEATURE_ID, default "pro").
 *   The SDK caches answers and serves stale ones during an outage; with no
 *   cached answer an outage resolves to Free and is logged.
 */
@Injectable()
export class PlanService {
  private readonly logger = new Logger(PlanService.name);
  private readonly client: Kelviq | null;
  private readonly enforced: boolean;
  private readonly featureId: string;

  constructor(config: ConfigService) {
    const key = (config.get<string>('KELVIQ_SERVER_API_KEY') ?? '').trim();
    this.enforced = config.get<string>('BILLING_ENFORCED') === 'true' && Boolean(key);
    this.featureId = (config.get<string>('KELVIQ_PRO_FEATURE_ID') ?? '').trim() || 'pro';
    this.client = this.enforced
      ? new Kelviq({ accessToken: key, environment: environmentFromEnv(config.get<string>('KELVIQ_ENV')) })
      : null;
  }

  get billingEnforced(): boolean {
    return this.enforced;
  }

  async planFor(userId: string): Promise<Plan> {
    if (!this.client) return 'pro';
    try {
      return (await this.client.entitlements.hasAccess({ customerId: userId, featureId: this.featureId })) ? 'pro' : 'free';
    } catch (e) {
      this.logger.warn(`entitlement check failed for ${userId}: ${(e as Error).message}`);
      return 'free';
    }
  }

  async limitsFor(userId: string): Promise<PlanLimits & { plan: Plan }> {
    const plan = await this.planFor(userId);
    return { plan, ...PLAN_LIMITS[plan] };
  }
}

@Global()
@Module({ providers: [PlanService], exports: [PlanService] })
export class PlanModule {}
