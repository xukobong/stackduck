import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { validateWebhookTarget } from './webhook-target';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { err } from '../common/errors';
import { ALERT_CHANNELS, METRIC_TYPES, MetricType, type AlertChannel } from '../common/types';
import { CHAT_CHANNELS, validateChatTarget, type ChatChannel } from './channels';
import { AlertFiring } from '../entities/alert-firing.entity';
import { AlertsService } from './alerts.service';
import { Throttle } from '@nestjs/throttler';
import { AlertRule } from '../entities/alert-rule.entity';
import { Project } from '../entities/project.entity';

class CreateRuleDto {
  @IsIn(METRIC_TYPES) metricType!: MetricType;
  @IsString() key!: string;
  @IsIn(['above', 'below']) condition!: 'above' | 'below';
  @IsInt() threshold!: number;
  @IsOptional() @IsInt() @Min(1) windowMinutes?: number;
  @IsIn(ALERT_CHANNELS) channel!: AlertChannel;
  @IsString() channelTarget!: string;
  @IsOptional() @IsIn(['active', 'muted']) status?: 'active' | 'muted';
  @IsOptional() @IsInt() @Min(1) cooldownMinutes?: number;
}

class TestChannelDto {
  @IsIn(ALERT_CHANNELS) channel!: AlertChannel;
  @IsString() channelTarget!: string;
}

class UpdateRuleDto {
  @IsOptional() @IsIn(METRIC_TYPES) metricType?: MetricType;
  @IsOptional() @IsString() key?: string;
  @IsOptional() @IsIn(['above', 'below']) condition?: 'above' | 'below';
  @IsOptional() @IsInt() threshold?: number;
  @IsOptional() @IsInt() @Min(1) windowMinutes?: number;
  @IsOptional() @IsIn(ALERT_CHANNELS) channel?: AlertChannel;
  @IsOptional() @IsString() channelTarget?: string;
  @IsOptional() @IsIn(['active', 'muted']) status?: 'active' | 'muted';
  @IsOptional() @IsInt() @Min(1) cooldownMinutes?: number;
}

@Controller('v1/projects/:projectId/alerts')
@UseGuards(JwtAuthGuard)
export class AlertsController {
  constructor(
    @InjectRepository(AlertRule) private readonly rules: Repository<AlertRule>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    private readonly config: ConfigService,
    @InjectRepository(AlertFiring) private readonly firings: Repository<AlertFiring>,
    private readonly alerts: AlertsService,
  ) {}

  /** Validates and returns the normalized target. */
  private async validateTarget(channel: string, target: string): Promise<string> {
    if ((CHAT_CHANNELS as string[]).includes(channel)) {
      if (channel === 'telegram' && !this.config.get<string>('TELEGRAM_BOT_TOKEN')?.trim()) {
        err(400, 'channel_unavailable', 'Telegram alerts aren’t set up on this Stackduck server.');
      }
      try { return validateChatTarget(channel as ChatChannel, target); }
      catch (e) { err(400, 'invalid_argument', (e as Error).message); }
    }
    if (channel === 'webhook') {
      const allowLocal = this.config.get<string>('NODE_ENV') !== 'production' &&
        this.config.get<string>('ALLOW_LOCAL_ALERT_WEBHOOKS') === 'true';
      try { await validateWebhookTarget(target, allowLocal); }
      catch (e) { err(400, 'invalid_argument', (e as Error).message); }
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      err(400, 'invalid_argument', 'Enter a valid email address.');
    }
    return target.trim();
  }

  private async own(userId: string, projectId: string) {
    const p = await this.projects.findOne({ where: { id: projectId } });
    return p && p.ownerId === userId ? p : null;
  }

  @Get()
  async list(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string) {
    if (!(await this.own(req.user.userId, projectId))) return err(404, 'not_found', 'Project not found.');
    return { rules: await this.rules.find({ where: { projectId }, order: { createdAt: 'DESC' } }) };
  }

  /** Notification history: what fired, whether it was delivered, and when it cleared. */
  @Get('firings')
  async listFirings(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string) {
    if (!(await this.own(req.user.userId, projectId))) return err(404, 'not_found', 'Project not found.');
    return { firings: await this.firings.find({ where: { projectId }, order: { firedAt: 'DESC' }, take: 50 }) };
  }

  /** Which delivery channels this server can use (Telegram needs a bot token). */
  @Get('channels')
  async channels(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string) {
    if (!(await this.own(req.user.userId, projectId))) return err(404, 'not_found', 'Project not found.');
    const bot = this.config.get<string>('TELEGRAM_BOT_USERNAME')?.trim().replace(/^@/, '') || null;
    return {
      email: true, webhook: true, slack: true, discord: true,
      telegram: Boolean(this.config.get<string>('TELEGRAM_BOT_TOKEN')?.trim()),
      telegramBot: bot,
    };
  }

  /** Sends a test message to a destination before the user saves a rule. */
  @Post('test')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async test(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string, @Body() dto: TestChannelDto) {
    const project = await this.own(req.user.userId, projectId);
    if (!project) return err(404, 'not_found', 'Project not found.');
    const target = await this.validateTarget(dto.channel, dto.channelTarget);
    try {
      await this.alerts.sendTest(dto.channel, target, project.name);
    } catch (e) {
      return err(502, 'delivery_failed', (e as Error).message);
    }
    return { ok: true };
  }

  @Post()
  async create(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string, @Body() dto: CreateRuleDto) {
    if (!(await this.own(req.user.userId, projectId))) return err(404, 'not_found', 'Project not found.');
    if (!dto.metricType || !dto.key || !dto.channelTarget) {
      return err(400, 'invalid_argument', '"metricType", "key" and "channelTarget" are required.');
    }
    const channelTarget = await this.validateTarget(dto.channel, dto.channelTarget);
    const rule = await this.rules.save(this.rules.create({
      projectId, metricType: dto.metricType as never, key: dto.key,
      condition: dto.condition, threshold: dto.threshold,
      windowMinutes: dto.windowMinutes ?? 60, channel: dto.channel,
      channelTarget, status: dto.status ?? 'active',
      cooldownMinutes: dto.cooldownMinutes ?? 60,
    }));
    return { rule };
  }

  @Patch(':ruleId')
  async update(
    @Req() req: { user: { userId: string } },
    @Param('projectId') projectId: string,
    @Param('ruleId') ruleId: string,
    @Body() dto: UpdateRuleDto,
  ) {
    if (!(await this.own(req.user.userId, projectId))) return err(404, 'not_found', 'Project not found.');
    const rule = await this.rules.findOne({ where: { id: ruleId, projectId } });
    if (!rule) return err(404, 'not_found', 'Alert rule not found.');
    const channelTarget = await this.validateTarget(dto.channel ?? rule.channel, dto.channelTarget ?? rule.channelTarget);
    const changedCondition = ['metricType', 'key', 'condition', 'threshold', 'windowMinutes']
      .some((field) => field in dto && dto[field] !== rule[field]);
    await this.rules.update({ id: ruleId }, {
      ...dto,
      channelTarget,
      ...(changedCondition || dto.status === 'muted' ? { triggeredAt: null } : {}),
      ...(changedCondition ? { lastTriggeredAt: null } : {}),
    });
    return { rule: await this.rules.findOneOrFail({ where: { id: ruleId } }) };
  }

  @Delete(':ruleId')
  async remove(@Req() req: { user: { userId: string } }, @Param('projectId') projectId: string, @Param('ruleId') ruleId: string) {
    if (!(await this.own(req.user.userId, projectId))) return err(404, 'not_found', 'Project not found.');
    const rule = await this.rules.findOne({ where: { id: ruleId, projectId } });
    if (!rule) return err(404, 'not_found', 'Alert rule not found.');
    await this.rules.delete({ id: ruleId });
    return { ok: true };
  }
}
