import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AlertFirings1791500000003 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`CREATE TABLE IF NOT EXISTS alert_firings (
      id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
      rule_id uuid NOT NULL REFERENCES alert_rules(id) ON DELETE CASCADE,
      project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      metric_type text NOT NULL, key text NOT NULL, condition text NOT NULL,
      threshold double precision NOT NULL, value double precision NOT NULL,
      channel text NOT NULL, delivered boolean NOT NULL, error text,
      attempts integer NOT NULL DEFAULT 1,
      fired_at timestamptz NOT NULL, resolved_at timestamptz
    )`);
    await runner.query('CREATE INDEX IF NOT EXISTS alert_firings_project_idx ON alert_firings(project_id, fired_at DESC)');
    await runner.query('CREATE INDEX IF NOT EXISTS alert_firings_rule_idx ON alert_firings(rule_id, fired_at DESC)');
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE IF EXISTS alert_firings');
  }
}
