import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Environment, ProjectStatus } from '../common/types';
import { Connector } from './connector.entity';
import { AlertRule } from './alert-rule.entity';

@Entity({ name: 'projects' })
export class Project {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  /** Replaces Firestore ownerId (Firebase uid) — now our own users.id */
  @Index()
  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId!: string;

  @Column({ type: 'text' })
  name!: string;

  @Column({ type: 'text', nullable: true })
  description?: string | null;

  @Column({ name: 'stack_tags', type: 'text', array: true, default: '{}' })
  stackTags!: string[];

  @Column({ name: 'repo_url', type: 'text', nullable: true })
  repoUrl?: string | null;

  @Column({ name: 'live_url', type: 'text', nullable: true })
  liveUrl?: string | null;

  @Column({ type: 'text', nullable: true })
  environment?: Environment | null;

  @Column({ type: 'text', default: 'active' })
  status!: ProjectStatus;

  @Column({ type: 'text', nullable: true })
  notes?: string | null;

  /** Public status page address (/s/:slug). Null = not shared. */
  @Column({ name: 'public_slug', type: 'text', nullable: true })
  publicSlug?: string | null;

  /** "metricType/key" entries shown on the public page (Pro). */
  @Column({ name: 'public_metrics', type: 'text', array: true, default: '{}' })
  publicMetrics!: string[];

  /** Owner chose to hide the "Made with Stackduck" badge (honoured on Pro only). */
  @Column({ name: 'public_hide_badge', type: 'boolean', default: false })
  publicHideBadge!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;

  @OneToMany(() => Connector, (c) => c.project)
  connectors?: Connector[];

  @OneToMany(() => AlertRule, (r) => r.project)
  alertRules?: AlertRule[];
}
