import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { postWebhook } from './webhook-target';
import { sendChat, type ChatChannel } from './channels';
import { AlertFiring } from '../entities/alert-firing.entity';
import { AlertRule } from '../entities/alert-rule.entity';
import { Project } from '../entities/project.entity';
import { User } from '../entities/user.entity';
import { PlanService } from '../billing/plan.service';
import { MetricsService } from '../metrics/metrics.service';
import { MailerService } from '../common/mailer.service';
import { formatNumber, humanKeyLabel } from '../insights/labels';

/**
 * Alert evaluation (Alerting Model §3–§5): scheduled every 5 minutes.
 * Sum for count-like keys, latest value for gauge-like keys. Cooldown
 * enforced via lastTriggeredAt + cooldownMinutes.
 * Delivery: email (Resend), signed-off JSON webhook, Slack, Discord, or
 * Telegram. Every attempt lands in alert_firings so users can see what fired,
 * whether it reached them, and when it cleared.
 */
@Injectable()
export class AlertsService {
  private readonly logger = new Logger(AlertsService.name);
  private readonly allowLocalWebhooks: boolean;
  private readonly telegramToken: string | undefined;
  private readonly appUrl: string;

  constructor(
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    private readonly metrics: MetricsService,
    private readonly mailer: MailerService,
    config: ConfigService,
    @InjectRepository(AlertFiring) private readonly firings: Repository<AlertFiring>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @Optional() private readonly plans?: PlanService,
    @Optional() @InjectRepository(User) private readonly users?: Repository<User>,
  ) {
    this.allowLocalWebhooks = config.get<string>('NODE_ENV') !== 'production' &&
      config.get<string>('ALLOW_LOCAL_ALERT_WEBHOOKS') === 'true';
    this.telegramToken = config.get<string>('TELEGRAM_BOT_TOKEN')?.trim() || undefined;
    this.appUrl = (config.get<string>('PUBLIC_APP_URL') ?? '').trim().replace(/\/+$/, '');
  }

  async evaluateAll(now = new Date()): Promise<{ evaluated: number; triggered: number }> {
    const rules = await this.rules.find({
      where: { status: 'active', project: { status: In(['active', 'paused']) } },
    });
    let triggered = 0;
    for (const rule of rules) {
      try {
        if (await this.evaluateOne(rule, now)) triggered += 1;
      } catch (e) {
        this.logger.warn(`alert ${rule.id} failed: ${(e as Error).message}`);
      }
    }
    return { evaluated: rules.length, triggered };
  }

  async evaluateOne(rule: AlertRule, now = new Date()): Promise<boolean> {
    const since = new Date(now.getTime() - rule.windowMinutes * 60000);
    const agg = await this.metrics.windowAggregate(rule.projectId, rule.metricType, rule.key, since, now);
    // Missing samples are unknown, not zero.
    if (agg.count === 0) return false;
    const value = agg.value;
    const fires = rule.condition === 'above' ? value > rule.threshold : value < rule.threshold;
    if (!fires) {
      if (rule.triggeredAt) {
        await this.rules.update({ id: rule.id }, { triggeredAt: null });
        await this.history(() => this.firings.update({ ruleId: rule.id, resolvedAt: IsNull() }, { resolvedAt: now }));
      }
      return false;
    }
    if (!rule.triggeredAt) await this.rules.update({ id: rule.id }, { triggeredAt: now });
    if (rule.lastTriggeredAt && now.getTime() - rule.lastTriggeredAt.getTime() < rule.cooldownMinutes * 60000) {
      return false; // in cooldown
    }
    try {
      await this.deliver(rule, value);
    } catch (e) {
      await this.record(rule, value, now, (e as Error).message);
      throw e;
    }
    await this.record(rule, value, now, null);
    await this.rules.update({ id: rule.id }, { lastTriggeredAt: now });
    return true;
  }

  /** History must never stop an alert from being evaluated or delivered. */
  private async history(fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (e) {
      this.logger.warn(`alert history write failed: ${(e as Error).message}`);
    }
  }

  private async record(rule: AlertRule, value: number, now: Date, error: string | null): Promise<void> {
    await this.history(async () => {
      if (error) {
        // Collapse repeated failures of the same open breach into one row.
        const open = await this.firings.findOne({
          where: { ruleId: rule.id, resolvedAt: IsNull(), delivered: false },
          order: { firedAt: 'DESC' },
        });
        if (open) {
          await this.firings.update({ id: open.id }, { attempts: open.attempts + 1, error, value });
          return;
        }
      }
      await this.firings.insert({
        ruleId: rule.id, projectId: rule.projectId, metricType: rule.metricType, key: rule.key,
        condition: rule.condition, threshold: rule.threshold, value, channel: rule.channel,
        delivered: !error, error, attempts: 1, firedAt: now,
      });
    });
  }

  private async projectName(rule: AlertRule): Promise<string> {
    try {
      return (await this.projects.findOne({ where: { id: rule.projectId }, select: { id: true, name: true } }))?.name ?? 'Your project';
    } catch {
      return 'Your project';
    }
  }

  /** One human sentence used by every channel. */
  alertText(projectName: string, rule: AlertRule, value: number): string {
    const direction = rule.condition === 'above' ? 'rose above' : 'fell below';
    const link = this.appUrl ? `\n${this.appUrl}/projects/${rule.projectId}?tab=alerts` : '';
    return `🔴 ${projectName}: ${humanKeyLabel(rule.key)} ${direction} ${formatNumber(rule.threshold)} — now ${formatNumber(value)} (last ${rule.windowMinutes} min).${link}`;
  }

  /**
   * A rule saved on a channel the owner's plan no longer includes (say, Slack
   * after leaving Pro) still reaches them: it goes to their account email.
   */
  private async downgradedTarget(rule: AlertRule): Promise<string | null> {
    if (!this.plans || !this.users || rule.channel === 'email') return null;
    const project = await this.projects.findOne({ where: { id: rule.projectId }, select: { id: true, ownerId: true } });
    if (!project) return null;
    if ((await this.plans.limitsFor(project.ownerId)).alertChannels.includes(rule.channel)) return null;
    const owner = await this.users.findOne({ where: { id: project.ownerId }, select: { id: true, email: true } });
    if (!owner?.email) throw new Error(`${rule.channel} alerts are part of Pro, and there is no account email to fall back to.`);
    return owner.email;
  }

  private async deliver(rule: AlertRule, value: number): Promise<void> {
    const fallback = await this.downgradedTarget(rule);
    if (fallback) {
      await this.sendEmail(await this.projectName(rule), { ...rule, channelTarget: fallback } as AlertRule, value);
      return;
    }
    if (rule.channel === 'webhook') {
      await postWebhook(rule.channelTarget, {
        ruleId: rule.id, projectId: rule.projectId,
        metricType: rule.metricType, key: rule.key,
        condition: rule.condition, threshold: rule.threshold,
        value, at: new Date().toISOString(),
      }, this.allowLocalWebhooks);
      return;
    }
    const name = await this.projectName(rule);
    if (rule.channel === 'email') {
      await this.sendEmail(name, rule, value);
      return;
    }
    await sendChat(rule.channel as ChatChannel, rule.channelTarget, this.alertText(name, rule, value), this.telegramToken);
  }

  private async sendEmail(projectName: string, rule: AlertRule, value: number): Promise<void> {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const direction = rule.condition === 'above' ? 'rose above' : 'fell below';
    const label = humanKeyLabel(rule.key);
    const subject = `Stackduck alert: ${projectName} — ${label} ${direction} ${formatNumber(rule.threshold)} (now ${formatNumber(value)})`;
    const link = this.appUrl ? `<p><a href="${esc(this.appUrl)}/projects/${esc(rule.projectId)}?tab=alerts">Open ${esc(projectName)} in Stackduck</a></p>` : '';
    const html = [
      `<p><strong>${esc(projectName)}</strong>: <strong>${esc(label)}</strong> ${direction} its threshold.</p>`,
      `<p>Value: <strong>${formatNumber(value)}</strong> · Threshold: <strong>${formatNumber(rule.threshold)}</strong> · Window: last ${rule.windowMinutes} minutes.</p>`,
      link,
      `<p style="color:#666">Rule ${esc(rule.id)} · ${new Date().toISOString()}</p>`,
    ].join('');
    await this.mailer.send(rule.channelTarget, subject, html);
    this.logger.log(`EMAIL alert sent: rule ${rule.id} value ${value}`);
  }

  /** Sends a one-off test message so users can check a channel before relying on it. */
  async sendTest(channel: AlertRule['channel'], target: string, projectName: string): Promise<void> {
    const text = `✅ Stackduck test for ${projectName}: alerts for this project will arrive here.`;
    if (channel === 'email') {
      await this.mailer.send(target, `Stackduck test alert for ${projectName}`, `<p>${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</p>`);
    } else if (channel === 'webhook') {
      await postWebhook(target, { test: true, projectName, at: new Date().toISOString() }, this.allowLocalWebhooks);
    } else {
      await sendChat(channel as ChatChannel, target, text, this.telegramToken);
    }
  }
}
