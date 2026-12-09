import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import { MailerService } from '../common/mailer.service';
import { AlertRule } from '../entities/alert-rule.entity';
import { Connector } from '../entities/connector.entity';
import { Project } from '../entities/project.entity';
import { User } from '../entities/user.entity';
import { buildDigest, digestSubject, renderDigestHtml, renderDigestText, type Digest, type DigestPeriod } from './digest';
import { InsightsService } from './insights.service';
import { digestPrefs, isDigestDue } from './schedule';
import { PlanService } from '../billing/plan.service';
import { sendChat, type ChatChannel } from '../alerts/channels';
import { AlertRulesService } from '../alerts/alert-rules.service';
import { err } from '../common/errors';

@Injectable()
export class DigestService {
  private readonly logger = new Logger(DigestService.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    @InjectRepository(Connector) private readonly connectors: Repository<Connector>,
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    private readonly insights: InsightsService,
    private readonly mailer: MailerService,
    private readonly config: ConfigService,
    private readonly plans: PlanService,
    private readonly destinations: AlertRulesService,
  ) {}

  /** The user's digest prefs as their plan allows: Free sends a daily preference weekly. */
  private async effectivePrefs(userId: string, raw: unknown) {
    const prefs = digestPrefs(raw as never);
    if (prefs.frequency === 'daily' && !(await this.plans.limitsFor(userId)).dailyDigest) return { ...prefs, frequency: 'weekly' as const };
    return prefs;
  }

  async preview(userId: string, period?: DigestPeriod) {
    const user = await this.users.findOne({ where: { id: userId } });
    const prefs = digestPrefs(user?.prefs);
    const p = period ?? ((await this.effectivePrefs(userId, user?.prefs)).frequency === 'daily' ? 'daily' : 'weekly');
    return { digest: await this.buildFor(userId, p), prefs };
  }

  async sendTestFor(userId: string) {
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user?.email) return err(400, 'no_email', 'Add an email address to your account to receive digests.');
    let sent: Digest | null;
    try {
      sent = await this.sendTo(user, (await this.effectivePrefs(user.id, user.prefs)).frequency === 'daily' ? 'daily' : 'weekly');
    } catch (e) {
      return err(503, 'email_unavailable', (e as Error).message);
    }
    if (!sent) return err(409, 'nothing_to_send', 'Add a project first — the digest summarizes your projects.');
    return { ok: true, to: user.email };
  }

  /** Validates (plan + destination), posts a sample so the user sees it work, then saves. */
  async setChat(userId: string, channel: ChatChannel, rawTarget: string) {
    if (!(await this.plans.limitsFor(userId)).chatDigest) {
      return err(403, 'plan_limit', 'Digests in Slack, Discord, and Telegram are part of Pro.');
    }
    const target = await this.destinations.validateDestination(channel, rawTarget);
    const user = await this.users.findOneOrFail({ where: { id: userId } });
    const chat = { channel, target };
    try {
      await this.sendChatDigest(chat, await this.buildFor(user.id, 'daily'));
    } catch (e) {
      return err(502, 'delivery_failed', `Couldn’t post there: ${(e as Error).message}`);
    }
    await this.users.update({ id: user.id }, { prefs: { ...(user.prefs ?? {}), digestChat: chat } as never });
    return { ok: true, digestChat: chat };
  }

  async clearChat(userId: string) {
    const user = await this.users.findOneOrFail({ where: { id: userId } });
    const { digestChat: _removed, ...rest } = user.prefs ?? {};
    void _removed;
    await this.users.update({ id: user.id }, { prefs: rest as never });
  }

  /** The saved chat destination, if the user's plan includes chat digests. */
  async chatDestination(user: User): Promise<{ channel: ChatChannel; target: string } | null> {
    const chat = (user.prefs ?? {})['digestChat'] as { channel: ChatChannel; target: string } | undefined;
    if (!chat) return null;
    return (await this.plans.limitsFor(user.id)).chatDigest ? chat : null;
  }

  async sendChatDigest(chat: { channel: ChatChannel; target: string }, d: Digest): Promise<void> {
    const text = `${d.period === 'daily' ? '🦆 Stackduck daily' : '🦆 Stackduck weekly'}\n${renderDigestText(d, this.appUrl())}`;
    await sendChat(chat.channel, chat.target, text, this.config.get<string>('TELEGRAM_BOT_TOKEN')?.trim() || undefined);
  }

  private appUrl(): string {
    return (this.config.get<string>('PUBLIC_APP_URL') ?? '').trim().replace(/\/+$/, '');
  }

  /** Builds the digest for one user from live data. Archived projects are left out. */
  async buildFor(userId: string, period: DigestPeriod, now = new Date()): Promise<Digest> {
    const projects = await this.projects.find({ where: { ownerId: userId, status: In(['active', 'paused']) }, order: { name: 'ASC' } });
    const ids = projects.map((p) => p.id);
    const [conns, firing, trends] = await Promise.all([
      ids.length ? this.connectors.find({ where: { projectId: In(ids) } }) : Promise.resolve([]),
      ids.length ? this.rules.find({ where: { projectId: In(ids), status: 'active', triggeredAt: Not(IsNull()) } }) : Promise.resolve([]),
      this.insights.trendsForProjects(ids, now),
    ]);
    return buildDigest(projects.map((p) => ({
      id: p.id,
      name: p.name,
      connectors: conns.filter((c) => c.projectId === p.id).map((c) => ({ type: c.type, status: c.status, lastError: c.lastError })),
      firingRules: firing.filter((r) => r.projectId === p.id).map((r) => ({ key: r.key, condition: r.condition, threshold: r.threshold })),
      trends: trends.get(p.id) ?? [],
    })), period, now);
  }

  render(d: Digest) {
    const appUrl = this.appUrl();
    return { subject: digestSubject(d), html: renderDigestHtml(d, appUrl), text: renderDigestText(d, appUrl) };
  }

  /**
   * Email (if the account has an address) plus chat (Pro, if configured).
   * Throws only when every configured destination failed.
   */
  async sendTo(user: User, period: DigestPeriod, now = new Date()): Promise<Digest | null> {
    const chat = await this.chatDestination(user);
    if (!user.email && !chat) return null;
    const digest = await this.buildFor(user.id, period, now);
    // Nothing to say to someone with no projects at all — don't send them noise.
    if (digest.counts.projects === 0) return null;
    const errors: string[] = [];
    let delivered = 0;
    if (user.email) {
      const { subject, html, text } = this.render(digest);
      try { await this.mailer.send(user.email, subject, html, text); delivered += 1; } catch (e) { errors.push((e as Error).message); }
    }
    if (chat) {
      try { await this.sendChatDigest(chat, digest); delivered += 1; } catch (e) { errors.push((e as Error).message); }
    }
    if (!delivered) throw new Error(errors.join(' '));
    if (errors.length) this.logger.warn(`digest for ${user.id} partly failed: ${errors.join(' ')}`);
    return digest;
  }

  /** Hourly sweep: sends to every user whose local digest hour is now. */
  async sendDue(now = new Date()): Promise<{ considered: number; sent: number; failed: number }> {
    const candidates = await this.users.find();
    let sent = 0;
    let failed = 0;
    for (const user of candidates) {
      if (digestPrefs(user.prefs).frequency === 'off') continue;
      let prefs;
      try {
        prefs = await this.effectivePrefs(user.id, user.prefs);
      } catch (e) {
        this.logger.warn(`digest plan check for ${user.id} failed: ${(e as Error).message}`);
        continue;
      }
      if (!isDigestDue(prefs, user.lastDigestSentAt, now)) continue;
      try {
        const d = await this.sendTo(user, prefs.frequency === 'daily' ? 'daily' : 'weekly', now);
        // Record the attempt even when skipped so we don't re-check every hour.
        await this.users.update({ id: user.id }, { lastDigestSentAt: now });
        if (d) sent += 1;
      } catch (e) {
        failed += 1;
        this.logger.warn(`digest for ${user.id} failed: ${(e as Error).message}`);
      }
    }
    return { considered: candidates.length, sent, failed };
  }
}
