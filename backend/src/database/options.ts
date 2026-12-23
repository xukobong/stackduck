import { ConfigService } from '@nestjs/config';
import type { PostgresDataSourceOptions } from 'typeorm/driver/postgres/PostgresDataSourceOptions';
import { User, RefreshToken } from '../entities/user.entity';
import { Project } from '../entities/project.entity';
import { Connector } from '../entities/connector.entity';
import { MetricPoint } from '../entities/metric-point.entity';
import { AlertRule } from '../entities/alert-rule.entity';
import { Feedback } from '../entities/feedback.entity';
import { IntegrationToken } from '../entities/integration-token.entity';
import { PasswordResetToken } from '../entities/password-reset.entity';
import { Baseline1791500000000 } from './migrations/1791500000000-baseline';
import { MonitoringReliability1791500000001 } from './migrations/1791500000001-monitoring-reliability';
import { Digest1791500000002 } from './migrations/1791500000002-digest';
import { AlertFirings1791500000003 } from './migrations/1791500000003-alert-firings';
import { AlertFiring } from '../entities/alert-firing.entity';
import { MetricDaily } from '../entities/metric-daily.entity';
import { HistoryAndSharing1791500000004 } from './migrations/1791500000004-history-and-sharing';
import { BachsBilling1791500000005 } from './migrations/1791500000005-bachs-billing';
import { BillingEvent, BillingSubscription } from '../entities/billing.entity';

export function databaseOptions(config: ConfigService): PostgresDataSourceOptions {
  return {
    type: 'postgres',
    url: config.get<string>('DATABASE_URL'),
    entities: [User, RefreshToken, Project, Connector, MetricPoint, MetricDaily, AlertRule, AlertFiring, Feedback, IntegrationToken, PasswordResetToken, BillingSubscription, BillingEvent],
    synchronize: false,
    migrations: [Baseline1791500000000, MonitoringReliability1791500000001, Digest1791500000002, AlertFirings1791500000003, HistoryAndSharing1791500000004, BachsBilling1791500000005],
    migrationsRun: false,
    ssl: config.get<string>('DATABASE_SSL') === 'true' ? { rejectUnauthorized: false } : false,
  };
}
