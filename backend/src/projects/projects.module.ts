import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AlertFiring } from '../entities/alert-firing.entity';
import { AlertRule } from '../entities/alert-rule.entity';
import { Connector } from '../entities/connector.entity';
import { MetricPoint } from '../entities/metric-point.entity';
import { Project } from '../entities/project.entity';
import { MetricsModule } from '../metrics/metrics.module';
import { InsightsModule } from '../insights/insights.module';
import { AuthModule } from '../auth/auth.module';
import { SuggestionsService } from './suggestions.service';
import { ProjectsService } from './projects.service';
import { SharingService } from './sharing.service';
import { PublicStatusController, SharingController } from './sharing.controller';
import { ProjectsController } from './projects.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Project, Connector, MetricPoint, AlertRule, AlertFiring]), MetricsModule, InsightsModule, AuthModule],
  controllers: [ProjectsController, SharingController, PublicStatusController],
  providers: [SuggestionsService, ProjectsService, SharingService],
})
export class ProjectsModule {}
