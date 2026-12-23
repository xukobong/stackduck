import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { Bachs, webhooks, type WebhookEvent, type WebhookHeaders } from '@bachs/sdk';
import { DataSource, type EntityManager } from 'typeorm';
import { BillingEvent, BillingSubscription } from '../entities/billing.entity';
import { User } from '../entities/user.entity';

export type Period = 'monthly' | 'yearly';

/** Statuses that keep Pro. past_due keeps access while Bachs retries the card. */
export const ACCESS_STATUSES = ['trialing', 'active', 'past_due'] as const;

const SUBSCRIPTION_EVENTS = new Set(['customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted']);

export type HandleResult = 'applied' | 'duplicate' | 'stale' | 'ignored' | 'unmatched';

interface SubscriptionData {
  subscription_id?: string;
  id?: string;
  status?: string;
  product_id?: string;
  current_period_end?: string | null;
  cancel_at_period_end?: boolean;
  customer?: { customer_id?: string; id?: string; email?: string | null } | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * Bachs (payments and subscriptions). Secrets stay server-side, and the user a
 * checkout is for always comes from the JWT. Access follows the subscription
 * state that Bachs webhooks report, saved in billing_subscriptions.
 */
@Injectable()
export class BachsService {
  private readonly logger = new Logger(BachsService.name);
  private client: Bachs | null = null;

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly db: DataSource,
  ) {}

  private value(name: string): string {
    return (this.config.get<string>(name) ?? '').trim();
  }

  get configured(): boolean {
    return Boolean(this.value('BACHS_API_KEY'));
  }

  bachs(): Bachs {
    if (this.client) return this.client;
    const apiKey = this.value('BACHS_API_KEY');
    if (!apiKey) throw new Error('BACHS_API_KEY is not set');
    this.client = new Bachs({ apiKey });
    return this.client;
  }

  /** The Bachs product for a Pro period, or '' when that plan is not on sale. */
  productFor(period: Period): string {
    return this.value(period === 'monthly' ? 'BACHS_PRO_MONTHLY' : 'BACHS_PRO_YEARLY');
  }

  /** The subscription that currently gives this user Pro, if any. */
  async activeSubscription(userId: string): Promise<BillingSubscription | null> {
    return this.db.getRepository(BillingSubscription)
      .createQueryBuilder('s')
      .where('s.user_id = :userId', { userId })
      .andWhere('s.status IN (:...statuses)', { statuses: [...ACCESS_STATUSES] })
      .orderBy('s.event_at', 'DESC')
      .getOne();
  }

  /** The newest subscription of any status, for the account page. */
  async latestSubscription(userId: string): Promise<BillingSubscription | null> {
    return this.db.getRepository(BillingSubscription).findOne({ where: { userId }, order: { eventAt: 'DESC' } });
  }

  /** Verifies the signature on the raw body. Throws BachsWebhookError when it does not match. */
  verify(rawBody: Buffer, headers: WebhookHeaders): WebhookEvent {
    const secret = this.value('BACHS_WEBHOOK_SECRET');
    if (!secret) throw new Error('BACHS_WEBHOOK_SECRET is not set');
    return webhooks.constructEvent(rawBody, headers, secret);
  }

  /**
   * Applies one verified event. The event id and the subscription it changes
   * are saved in one transaction, so a failure rolls both back and Bachs retries.
   */
  async handle(event: WebhookEvent): Promise<HandleResult> {
    return this.db.transaction(async (tx) => {
      const inserted = await tx.createQueryBuilder().insert().into(BillingEvent)
        .values({ id: event.id, type: event.type }).orIgnore().returning('id').execute();
      if (!inserted.raw?.length) return 'duplicate';
      if (!SUBSCRIPTION_EVENTS.has(event.type)) return 'ignored';
      return this.saveSubscription(tx, event);
    });
  }

  private async saveSubscription(tx: EntityManager, event: WebhookEvent): Promise<HandleResult> {
    const data = event.data as SubscriptionData;
    const subscriptionId = data.subscription_id ?? data.id;
    const customerId = data.customer?.customer_id ?? data.customer?.id;
    if (!subscriptionId || !customerId || !data.status) {
      this.logger.warn(`bachs ${event.type} ${event.id}: missing subscription, customer or status`);
      return 'ignored';
    }
    const userId = await this.resolveUser(tx, data, customerId);
    if (!userId) {
      this.logger.warn(`bachs ${event.type} ${event.id}: no user for customer ${customerId}`);
      return 'unmatched';
    }

    const repo = tx.getRepository(BillingSubscription);
    // Lock the row so two deliveries for one subscription apply one after the other.
    const saved = await repo.createQueryBuilder('s').setLock('pessimistic_write')
      .where('s.subscription_id = :id', { id: subscriptionId }).getOne();
    const eventAt = new Date(event.created_at);
    if (saved && saved.eventAt.getTime() > eventAt.getTime()) return 'stale';

    await repo.save({
      subscriptionId,
      userId,
      customerId,
      productId: data.product_id ?? null,
      status: event.type === 'customer.subscription.deleted' ? 'canceled' : data.status,
      currentPeriodEnd: data.current_period_end ? new Date(data.current_period_end) : null,
      cancelAtPeriodEnd: Boolean(data.cancel_at_period_end),
      eventAt,
    });
    await tx.createQueryBuilder().update(User).set({ bachsCustomerId: customerId })
      .where('id = :userId AND bachs_customer_id IS NULL', { userId }).execute();
    return 'applied';
  }

  /** Our user id from the checkout metadata, else the saved customer id, else the customer's email. */
  private async resolveUser(tx: EntityManager, data: SubscriptionData, customerId: string): Promise<string | null> {
    const users = tx.getRepository(User);
    const fromMeta = data.metadata?.['user_id'];
    if (typeof fromMeta === 'string' && /^[0-9a-f-]{36}$/i.test(fromMeta)) {
      const user = await users.findOne({ where: { id: fromMeta }, select: { id: true } });
      if (user) return user.id;
    }
    const byCustomer = await users.findOne({ where: { bachsCustomerId: customerId }, select: { id: true } });
    if (byCustomer) return byCustomer.id;
    const email = data.customer?.email?.trim();
    if (email) {
      const byEmail = await users.findOne({ where: { email }, select: { id: true } });
      if (byEmail) return byEmail.id;
    }
    return null;
  }
}
