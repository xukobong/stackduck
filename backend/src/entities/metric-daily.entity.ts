import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One row per (project, metric, key, UTC day), kept after raw points age out
 * of the 30-day retention window. Powers charts longer than a month.
 */
@Entity({ name: 'metric_daily' })
export class MetricDaily {
  @PrimaryColumn({ name: 'project_id', type: 'uuid' })
  projectId!: string;

  @PrimaryColumn({ name: 'metric_type', type: 'text' })
  metricType!: string;

  @PrimaryColumn({ type: 'text' })
  key!: string;

  @PrimaryColumn({ type: 'date' })
  day!: string;

  @Column({ type: 'double precision' })
  sum!: number;

  @Column({ type: 'double precision', nullable: true })
  last?: number | null;

  @Column({ type: 'double precision', nullable: true })
  min?: number | null;

  @Column({ type: 'double precision', nullable: true })
  max?: number | null;

  @Column({ type: 'int' })
  count!: number;

  @Column({ type: 'text' })
  aggregation!: 'sum' | 'last';
}
