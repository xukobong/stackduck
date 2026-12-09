import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { err } from '../common/errors';
import { ALERT_CHANNELS, METRIC_TYPES, MetricType, type AlertChannel } from '../common/types';
import { ProjectAccess } from '../projects/project-access';
import { AlertRulesService } from './alert-rules.service';
import { AlertsService } from './alerts.service';
import { PlanService, channelLimitMessage } from '../billing/plan.service';

type Req = { user: { userId: string } };

class CreateRuleDto {
  @IsIn(METRIC_TYPES) metricType!: MetricType;
  @IsString() key!: string;
  @IsIn(['above', 'below']) condition!: 'above' | 'below';
  @IsNumber() threshold!: number;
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
  @IsOptional() @IsNumber() threshold?: number;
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
    private readonly access: ProjectAccess,
    private readonly rules: AlertRulesService,
    private readonly alerts: AlertsService,
    private readonly plans: PlanService,
  ) {}

  /** Free delivers by email only; other channels are Pro. */
  private async assertChannel(userId: string, channel: AlertChannel | undefined): Promise<void> {
    if (!channel) return;
    if (!(await this.plans.limitsFor(userId)).alertChannels.includes(channel)) err(403, 'plan_limit', channelLimitMessage(channel));
  }

  @Get()
  async list(@Req() req: Req, @Param('projectId') projectId: string) {
    await this.access.owned(req.user.userId, projectId);
    return { rules: await this.rules.list(projectId) };
  }

  /** Notification history: what fired, whether it was delivered, and when it cleared. */
  @Get('firings')
  async listFirings(@Req() req: Req, @Param('projectId') projectId: string) {
    await this.access.owned(req.user.userId, projectId);
    return { firings: await this.rules.history(projectId) };
  }

  /** Which delivery channels this server can use (Telegram needs a bot token). */
  @Get('channels')
  async channels(@Req() req: Req, @Param('projectId') projectId: string) {
    await this.access.owned(req.user.userId, projectId);
    return this.rules.channels();
  }

  /** Sends a test message to a destination before the user saves a rule. */
  @Post('test')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  async test(@Req() req: Req, @Param('projectId') projectId: string, @Body() dto: TestChannelDto) {
    const project = await this.access.owned(req.user.userId, projectId);
    await this.assertChannel(req.user.userId, dto.channel);
    const target = await this.rules.validateDestination(dto.channel, dto.channelTarget);
    try {
      await this.alerts.sendTest(dto.channel, target, project.name);
    } catch (e) {
      return err(502, 'delivery_failed', (e as Error).message);
    }
    return { ok: true };
  }

  @Post()
  async create(@Req() req: Req, @Param('projectId') projectId: string, @Body() dto: CreateRuleDto) {
    await this.access.owned(req.user.userId, projectId);
    await this.assertChannel(req.user.userId, dto.channel);
    return { rule: await this.rules.create(projectId, dto) };
  }

  @Patch(':ruleId')
  async update(@Req() req: Req, @Param('projectId') projectId: string, @Param('ruleId') ruleId: string, @Body() dto: UpdateRuleDto) {
    await this.access.owned(req.user.userId, projectId);
    await this.assertChannel(req.user.userId, dto.channel);
    return { rule: await this.rules.update(projectId, ruleId, dto) };
  }

  @Delete(':ruleId')
  async remove(@Req() req: Req, @Param('projectId') projectId: string, @Param('ruleId') ruleId: string) {
    await this.access.owned(req.user.userId, projectId);
    await this.rules.remove(projectId, ruleId);
    return { ok: true };
  }
}
