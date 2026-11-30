import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertsModule } from '../alerts/alerts.module';
import { AlertRule } from '../entities/alert-rule.entity';
import { Connector } from '../entities/connector.entity';
import { MetricPoint } from '../entities/metric-point.entity';
import { Project } from '../entities/project.entity';
import { User } from '../entities/user.entity';
import { DigestController } from './digest.controller';
import { DigestService } from './digest.service';
import { InsightsService } from './insights.service';

@Module({
  imports: [TypeOrmModule.forFeature([User, Project, Connector, AlertRule, MetricPoint]), AlertsModule],
  controllers: [DigestController],
  providers: [InsightsService, DigestService],
  exports: [InsightsService, DigestService],
})
export class InsightsModule {}
