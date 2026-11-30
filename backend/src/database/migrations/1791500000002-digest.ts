import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Digest1791500000002 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS last_digest_sent_at timestamptz');
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE users DROP COLUMN IF EXISTS last_digest_sent_at');
  }
}
