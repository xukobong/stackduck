import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

/**
 * A Bachs subscription as its latest webhook described it. Access to Pro is
 * decided from this row, never from a checkout redirect.
 */
@Entity({ name: 'billing_subscriptions' })
export class BillingSubscription {
  @PrimaryColumn({ name: 'subscription_id', type: 'text' })
  subscriptionId!: string;

  @Index()
  @Column({ name: 'user_id', type: 'uuid' })
  userId!: string;

  @Column({ name: 'customer_id', type: 'text' })
  customerId!: string;

  @Column({ name: 'product_id', type: 'text', nullable: true })
  productId?: string | null;

  /** trialing, active, past_due, unpaid, canceled or paused. */
  @Column({ type: 'text' })
  status!: string;

  @Column({ name: 'current_period_end', type: 'timestamptz', nullable: true })
  currentPeriodEnd?: Date | null;

  @Column({ name: 'cancel_at_period_end', type: 'boolean', default: false })
  cancelAtPeriodEnd!: boolean;

  /** created_at of the event this row was last saved from, so older deliveries never overwrite newer state. */
  @Column({ name: 'event_at', type: 'timestamptz' })
  eventAt!: Date;
}

/** Webhook events already handled, so a redelivery is not applied twice. */
@Entity({ name: 'billing_events' })
export class BillingEvent {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  type!: string;

  @Column({ name: 'received_at', type: 'timestamptz', default: () => 'now()' })
  receivedAt!: Date;
}
