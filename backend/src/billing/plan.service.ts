import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kelviq, environmentFromEnv } from '@kelviq/node-sdk';

import { ALERT_CHANNELS, type AlertChannel } from '../common/types';

export type Plan = 'free' | 'pro';

export interface PlanLimits {
  /** Active and paused projects the plan monitors. Null means unlimited. */
  maxProjects: number | null;
  pollMinutes: number;
  historyDays: number;
  /** Where alert rules may deliver. */
  alertChannels: readonly AlertChannel[];
  /** Daily digests; without it a daily preference is sent weekly. */
  dailyDigest: boolean;
  chatDigest: boolean;
  publicMetrics: boolean;
  hideBadge: boolean;
}

/** What each plan unlocks. One place, so the API, jobs, and pricing page agree. */
export const PLAN_LIMITS: Record<Plan, PlanLimits> = {
  free: { maxProjects: 3, pollMinutes: 60, historyDays: 30, alertChannels: ['email'], dailyDigest: false, chatDigest: false, publicMetrics: false, hideBadge: false },
  pro: { maxProjects: null, pollMinutes: 5, historyDays: 365, alertChannels: ALERT_CHANNELS, dailyDigest: true, chatDigest: true, publicMetrics: true, hideBadge: true },
};

const CHANNEL_NAMES: Record<string, string> = { slack: 'Slack', discord: 'Discord', telegram: 'Telegram', webhook: 'Webhook', email: 'Email' };

/** The 403 a Free user gets for a channel their plan doesn't include. */
export function channelLimitMessage(channel: string): string {
  return `${CHANNEL_NAMES[channel] ?? channel} alerts are part of Pro. Free alerts go by email.`;
}

export function projectLimitMessage(max: number): string {
  return `Free includes ${max} projects. Archive one to make room, or upgrade to Pro for unlimited projects.`;
}

/**
 * The projects a plan monitors: the oldest `maxProjects`, so a downgrade never
 * silently swaps which ones keep refreshing.
 */
export function monitoredProjectIds<T extends { id: string; createdAt?: Date | null }>(projects: T[], maxProjects: number | null): Set<string> {
  const sorted = [...projects].sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0));
  return new Set((maxProjects === null ? sorted : sorted.slice(0, maxProjects)).map((p) => p.id));
}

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
