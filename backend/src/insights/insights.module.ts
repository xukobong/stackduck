import { Controller, Get, Module, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { err } from '../common/errors';
import { AlertRule } from '../entities/alert-rule.entity';
import { Connector } from '../entities/connector.entity';
import { MetricPoint } from '../entities/metric-point.entity';
import { Project } from '../entities/project.entity';
import { User } from '../entities/user.entity';
import { DigestService } from './digest.service';
import { InsightsService } from './insights.service';
import { digestPrefs } from './schedule';

@Controller('v1/digest')
@UseGuards(JwtAuthGuard)
export class DigestController {
  constructor(
    private readonly digests: DigestService,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  /** The digest as it would be sent right now — powers the in-app "Today" panel. */
  @Get()
  async preview(@Req() req: { user: { userId: string } }, @Query('period') period?: string) {
    const user = await this.users.findOne({ where: { id: req.user.userId } });
    const prefs = digestPrefs(user?.prefs);
    const p = period === 'daily' || period === 'weekly' ? period : prefs.frequency === 'daily' ? 'daily' : 'weekly';
    return { digest: await this.digests.buildFor(req.user.userId, p), prefs };
  }

  /** Sends the digest to the signed-in user's own address, now. */
  @Post('send-test')
  @Throttle({ default: { ttl: 3_600_000, limit: 5 } })
  async sendTest(@Req() req: { user: { userId: string } }) {
    const user = await this.users.findOne({ where: { id: req.user.userId } });
    if (!user?.email) return err(400, 'no_email', 'Add an email address to your account to receive digests.');
    const prefs = digestPrefs(user.prefs);
    let sent;
    try {
      sent = await this.digests.sendTo(user, prefs.frequency === 'daily' ? 'daily' : 'weekly');
    } catch (e) {
      return err(503, 'email_unavailable', (e as Error).message);
    }
    if (!sent) return err(409, 'nothing_to_send', 'Add a project first — the digest summarizes your projects.');
    return { ok: true, to: user.email };
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([User, Project, Connector, AlertRule, MetricPoint])],
  controllers: [DigestController],
  providers: [InsightsService, DigestService],
  exports: [InsightsService, DigestService],
})
export class InsightsModule {}
