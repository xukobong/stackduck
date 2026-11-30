import type { MigrationInterface, QueryRunner } from 'typeorm';
import { ROLLUP_SQL } from '../../metrics/rollup';

export class HistoryAndSharing1791500000004 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE IF NOT EXISTS metric_daily (
      project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      metric_type text NOT NULL, key text NOT NULL, day date NOT NULL,
      sum double precision NOT NULL, last double precision, min double precision, max double precision,
      count integer NOT NULL, aggregation text NOT NULL,
      PRIMARY KEY (project_id, metric_type, key, day)
    )`);
    // Backfill from whatever raw history is still retained.
    await runner.query(ROLLUP_SQL, [new Date(0).toISOString()]);
    // 30 was the old hard-coded default; null now means "follow the plan cadence".
    await runner.query('UPDATE connectors SET poll_interval_minutes = NULL WHERE poll_interval_minutes = 30');
    await runner.query('ALTER TABLE projects ADD COLUMN IF NOT EXISTS public_slug text');
    await runner.query("ALTER TABLE projects ADD COLUMN IF NOT EXISTS public_metrics text[] NOT NULL DEFAULT '{}'");
    await runner.query('ALTER TABLE projects ADD COLUMN IF NOT EXISTS public_hide_badge boolean NOT NULL DEFAULT false');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS projects_public_slug_unique ON projects(public_slug) WHERE public_slug IS NOT NULL');
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP INDEX IF EXISTS projects_public_slug_unique');
    await runner.query('ALTER TABLE projects DROP COLUMN IF EXISTS public_hide_badge');
    await runner.query('ALTER TABLE projects DROP COLUMN IF EXISTS public_metrics');
    await runner.query('ALTER TABLE projects DROP COLUMN IF EXISTS public_slug');
    await runner.query('DROP TABLE IF EXISTS metric_daily');
  }
}
