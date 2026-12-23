import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Bachs billing: subscription state from webhooks, processed event ids, and each user's Bachs customer. */
export class BachsBilling1791500000005 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS bachs_customer_id text');
    await runner.query('CREATE UNIQUE INDEX IF NOT EXISTS users_bachs_customer_unique ON users(bachs_customer_id) WHERE bachs_customer_id IS NOT NULL');
    await runner.query(`CREATE TABLE IF NOT EXISTS billing_subscriptions (
      subscription_id text PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      customer_id text NOT NULL,
      product_id text,
      status text NOT NULL,
      current_period_end timestamptz,
      cancel_at_period_end boolean NOT NULL DEFAULT false,
      event_at timestamptz NOT NULL
    )`);
    await runner.query('CREATE INDEX IF NOT EXISTS billing_subscriptions_user ON billing_subscriptions(user_id)');
    await runner.query(`CREATE TABLE IF NOT EXISTS billing_events (
      id text PRIMARY KEY,
      type text NOT NULL,
      received_at timestamptz NOT NULL DEFAULT now()
    )`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE IF EXISTS billing_events');
    await runner.query('DROP TABLE IF EXISTS billing_subscriptions');
    await runner.query('DROP INDEX IF EXISTS users_bachs_customer_unique');
    await runner.query('ALTER TABLE users DROP COLUMN IF EXISTS bachs_customer_id');
  }
}
