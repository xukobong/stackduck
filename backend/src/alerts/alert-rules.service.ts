import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { err } from '../common/errors';
import type { AlertChannel, MetricType } from '../common/types';
import { AlertFiring } from '../entities/alert-firing.entity';
import { AlertRule } from '../entities/alert-rule.entity';
import { CHAT_CHANNELS, validateChatTarget, type ChatChannel } from './channels';
import { validateWebhookTarget } from './webhook-target';

export interface RuleInput {
  metricType: MetricType;
  key: string;
  condition: 'above' | 'below';
  threshold: number;
  windowMinutes?: number;
  channel: AlertChannel;
  channelTarget: string;
  status?: 'active' | 'muted';
  cooldownMinutes?: number;
}

/** Alert rule CRUD, history, and destination validation (evaluation lives in AlertsService). */
@Injectable()
export class AlertRulesService {
  constructor(
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    @InjectRepository(AlertFiring) private readonly firings: Repository<AlertFiring>,
    private readonly config: ConfigService,
  ) {}

  get telegramAvailable(): boolean {
    return Boolean(this.config.get<string>('TELEGRAM_BOT_TOKEN')?.trim());
  }

  channels() {
    return {
      email: true, webhook: true, slack: true, discord: true,
      telegram: this.telegramAvailable,
      telegramBot: this.config.get<string>('TELEGRAM_BOT_USERNAME')?.trim().replace(/^@/, '') || null,
    };
  }

  /** Checks a destination and returns it normalized, or throws a 400 the form can show. */
  async validateDestination(channel: string, target: string): Promise<string> {
    if ((CHAT_CHANNELS as string[]).includes(channel)) {
      if (channel === 'telegram' && !this.telegramAvailable) {
        return err(400, 'channel_unavailable', 'Telegram isn’t set up on this Stackduck server.');
      }
      try { return validateChatTarget(channel as ChatChannel, target); } catch (e) { return err(400, 'invalid_argument', (e as Error).message); }
    }
    if (channel === 'webhook') {
      const allowLocal = this.config.get<string>('NODE_ENV') !== 'production' && this.config.get<string>('ALLOW_LOCAL_ALERT_WEBHOOKS') === 'true';
      try { await validateWebhookTarget(target, allowLocal); } catch (e) { return err(400, 'invalid_argument', (e as Error).message); }
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      return err(400, 'invalid_argument', 'Enter a valid email address.');
    }
    return target.trim();
  }

  list(projectId: string) {
    return this.rules.find({ where: { projectId }, order: { createdAt: 'DESC' } });
  }

  history(projectId: string) {
    return this.firings.find({ where: { projectId }, order: { firedAt: 'DESC' }, take: 50 });
  }

  async create(projectId: string, input: RuleInput) {
    if (!input.metricType || !input.key || !input.channelTarget) {
      return err(400, 'invalid_argument', '"metricType", "key" and "channelTarget" are required.');
    }
    const channelTarget = await this.validateDestination(input.channel, input.channelTarget);
    return this.rules.save(this.rules.create({
      projectId, metricType: input.metricType, key: input.key, condition: input.condition, threshold: input.threshold,
      windowMinutes: input.windowMinutes ?? 60, channel: input.channel, channelTarget,
      status: input.status ?? 'active', cooldownMinutes: input.cooldownMinutes ?? 60,
    }));
  }

  private async find(projectId: string, ruleId: string) {
    const rule = await this.rules.findOne({ where: { id: ruleId, projectId } });
    return rule ?? err(404, 'not_found', 'Alert rule not found.');
  }

  /** Changing what a rule measures resets its breach and cooldown; muting clears the breach. */
  async update(projectId: string, ruleId: string, patch: Partial<RuleInput>) {
    const rule = await this.find(projectId, ruleId);
    const channelTarget = await this.validateDestination(patch.channel ?? rule.channel, patch.channelTarget ?? rule.channelTarget);
    const changedCondition = (['metricType', 'key', 'condition', 'threshold', 'windowMinutes'] as const)
      .some((field) => field in patch && patch[field] !== rule[field]);
    await this.rules.update({ id: ruleId }, {
      ...patch,
      channelTarget,
      ...(changedCondition || patch.status === 'muted' ? { triggeredAt: null } : {}),
      ...(changedCondition ? { lastTriggeredAt: null } : {}),
    });
    return this.rules.findOneOrFail({ where: { id: ruleId } });
  }

  async remove(projectId: string, ruleId: string) {
    await this.find(projectId, ruleId);
    await this.rules.delete({ id: ruleId });
  }
}
