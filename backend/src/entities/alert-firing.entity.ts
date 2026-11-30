import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * One notification attempt for an alert rule. Repeated failed attempts while
 * the same breach is open update one row (attempts++), so a broken Slack hook
 * doesn't fill the history with a row every five minutes.
 */
@Entity({ name: 'alert_firings' })
@Index(['projectId', 'firedAt'])
@Index(['ruleId', 'firedAt'])
export class AlertFiring {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'rule_id', type: 'uuid' })
  ruleId!: string;

  @Column({ name: 'project_id', type: 'uuid' })
  projectId!: string;

  @Column({ name: 'metric_type', type: 'text' })
  metricType!: string;

  @Column({ type: 'text' })
  key!: string;

  @Column({ type: 'text' })
  condition!: 'above' | 'below';

  @Column({ type: 'double precision' })
  threshold!: number;

  @Column({ type: 'double precision' })
  value!: number;

  @Column({ type: 'text' })
  channel!: string;

  @Column({ type: 'boolean' })
  delivered!: boolean;

  @Column({ type: 'text', nullable: true })
  error?: string | null;

  @Column({ type: 'int', default: 1 })
  attempts!: number;

  @Column({ name: 'fired_at', type: 'timestamptz' })
  firedAt!: Date;

  /** When the breach cleared. Null while it is still breaching. */
  @Column({ name: 'resolved_at', type: 'timestamptz', nullable: true })
  resolvedAt?: Date | null;
}
