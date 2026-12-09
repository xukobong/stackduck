import { User } from '../entities/user.entity';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertRule } from '../entities/alert-rule.entity';
import { AlertFiring } from '../entities/alert-firing.entity';
import { Project } from '../entities/project.entity';
import { MetricsModule } from '../metrics/metrics.module';
import { AlertsController } from './alerts.controller';
import { AlertsService } from './alerts.service';
import { AlertRulesService } from './alert-rules.service';

@Module({
  imports: [TypeOrmModule.forFeature([AlertRule, AlertFiring, Project, User]), MetricsModule],
  controllers: [AlertsController],
  providers: [AlertsService, AlertRulesService],
  exports: [AlertsService, AlertRulesService],
})
export class AlertsModule {}
