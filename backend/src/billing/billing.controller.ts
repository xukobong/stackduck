import { Body, Controller, Get, HttpCode, Logger, Post, Req, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { IsIn, IsString } from 'class-validator';
import { BachsApiError, BachsNetworkError, BachsResponseError, BachsWebhookError, type WebhookEvent } from '@bachs/sdk';
import { Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AuditService } from '../common/audit.service';
import { err } from '../common/errors';
import { User } from '../entities/user.entity';
import { BachsService, type Period } from './bachs.service';
import { PLAN_LIMITS, PlanService } from './plan.service';

// Display prices in USD; what is charged comes from the Bachs products.
const MONTHLY_PRICE = 8;
const YEARLY_PRICE = 80; // two months free

class CheckoutDto {
  @IsString() tier!: string;
  @IsIn(['monthly', 'yearly']) period!: Period;
}

const outcomeUnknown = (e: unknown) =>
  (e instanceof BachsApiError || e instanceof BachsNetworkError || e instanceof BachsResponseError) && e.outcomeUnknown;

/**
 * Billing through Bachs. Checkout and the portal act for the user in the JWT,
 * never a user named in the request. Pro access follows webhooks only.
 */
@Controller('v1/billing')
export class BillingController {
  private readonly logger = new Logger(BillingController.name);

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly config: ConfigService,
    private readonly audit: AuditService,
    private readonly planService: PlanService,
    private readonly bachs: BachsService,
  ) {}

  private offers() {
    const on = this.bachs.configured;
    return (['monthly', 'yearly'] as const).map((period) => {
      const product = this.bachs.productFor(period);
      return { tier: 'pro', period, price: period === 'monthly' ? MONTHLY_PRICE : YEARLY_PRICE, product, offered: on && Boolean(product) };
    });
  }

  /** Bachs refuses localhost and private addresses as return URLs, so only a public https app URL is sent. */
  private returnUrl(path: string): string | undefined {
    const base = (this.config.get<string>('PUBLIC_APP_URL') ?? '').trim().replace(/\/+$/, '');
    if (!/^https:\/\//.test(base) || /\/\/(localhost|127\.|10\.|192\.168\.)/.test(base)) return undefined;
    return `${base}${path}`;
  }

  /** GET /v1/billing/me: the signed-in user's plan, what it unlocks, and their subscription. */
  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: { user: { userId: string } }) {
    const limits = await this.planService.limitsFor(req.user.userId);
    const sub = this.bachs.configured ? await this.bachs.latestSubscription(req.user.userId) : null;
    return {
      ...limits,
      billingEnforced: this.planService.billingEnforced,
      subscription: sub && {
        status: sub.status,
        period: sub.productId === this.bachs.productFor('yearly') ? 'yearly' : 'monthly',
        currentPeriodEnd: sub.currentPeriodEnd?.toISOString() ?? null,
        cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
      },
    };
  }

  /** GET /v1/billing/plans: PUBLIC display catalog (no product ids leak). */
  @Get('plans')
  plans() {
    return {
      currency: 'USD',
      teamsNote: 'Teams/Enterprise plans are coming soon.',
      plans: this.offers().map(({ tier, period, price, offered }) => ({ tier, period, price, offered })),
      // What each plan unlocks: the pricing page renders its comparison from this.
      limits: PLAN_LIMITS,
      // False during early access: everyone gets Pro, so pages say "free" rather than quoting limits.
      billingEnforced: this.planService.billingEnforced,
    };
  }

  /** POST /v1/billing/checkout {tier, period} → {checkoutUrl}, a Bachs-hosted payment page. */
  @UseGuards(JwtAuthGuard)
  @Post('checkout')
  async checkout(@Req() req: { user: { userId: string } }, @Body() dto: CheckoutDto) {
    const offer = this.offers().find((o) => o.tier === dto.tier && o.period === dto.period);
    if (!offer) return err(400, 'invalid_argument', 'Unknown plan or period.');
    if (!offer.offered) {
      return err(409, 'plan-not-published', 'This plan isn’t on sale yet. Everything is free during early access.');
    }
    const userId = req.user.userId;
    if (await this.bachs.activeSubscription(userId)) {
      return err(409, 'already-subscribed', 'You already have Pro. Use Manage billing to change or cancel it.');
    }
    const user = await this.users.findOne({ where: { id: userId } });
    if (!user?.email && !user?.bachsCustomerId) {
      return err(400, 'no-email', 'Add an email address to your account before subscribing.');
    }
    try {
      const session = await this.bachs.bachs().checkoutSessions.create({
        product_cart: [{ product_id: offer.product, quantity: 1 }],
        customer: user.bachsCustomerId
          ? { customer_id: user.bachsCustomerId }
          : { email: user.email!, name: user.displayName?.trim() || user.email!.split('@')[0] },
        billing_currency: 'USD',
        metadata: { user_id: userId, plan: 'pro', period: dto.period },
        success_url: this.returnUrl('/billing/success'),
        cancel_url: this.returnUrl('/pricing'),
      });
      this.audit.event('billing.checkout.started', { user_id: userId, period: dto.period });
      return { checkoutUrl: session.checkout_url };
    } catch (e) {
      this.logger.error(`checkout ${userId}${outcomeUnknown(e) ? ' (outcome unknown)' : ''}: ${(e as Error).message}`);
      return err(502, 'checkout-unavailable', 'Couldn’t start checkout. Try again in a minute.');
    }
  }

  /** POST /v1/billing/portal → {portalUrl}, where the customer manages or cancels Pro. */
  @UseGuards(JwtAuthGuard)
  @Post('portal')
  async portal(@Req() req: { user: { userId: string } }) {
    if (!this.bachs.configured) return err(400, 'portal-unavailable', 'Billing isn’t set up on this server.');
    const user = await this.users.findOne({ where: { id: req.user.userId } });
    const customerId = user?.bachsCustomerId ?? (await this.bachs.latestSubscription(req.user.userId))?.customerId;
    if (!customerId) return err(400, 'no-subscription', 'You don’t have a subscription yet, so there’s no billing to manage.');
    try {
      const session = await this.bachs.bachs().customerPortal.createSession(customerId);
      return { portalUrl: session.url };
    } catch (e) {
      this.logger.warn(`portal ${req.user.userId}: ${(e as Error).message}`);
      return err(502, 'portal-unavailable', 'Couldn’t open billing. Try again in a minute.');
    }
  }

  /**
   * POST /v1/billing/webhooks: PUBLIC, gated by the X-Bachs-Signature-V2
   * header. main.ts keeps this route's body raw. 400 only for a bad
   * signature; any other failure is a 5xx so Bachs retries the delivery.
   */
  @Post('webhooks')
  @HttpCode(200)
  async webhooks(@Req() req: { body: Buffer; headers: Record<string, string | string[] | undefined> }) {
    if (!Buffer.isBuffer(req.body)) return err(400, 'invalid_event', 'Malformed webhook payload.');
    let event: WebhookEvent;
    try {
      event = this.bachs.verify(req.body, req.headers);
    } catch (e) {
      if (e instanceof BachsWebhookError) return err(400, 'bad_signature', 'Invalid webhook signature.');
      this.logger.error(`bachs webhook: ${(e as Error).message}`);
      return err(500, 'internal', 'Billing webhooks are not configured.');
    }
    const result = await this.bachs.handle(event);
    this.audit.event('billing.webhook.received', { type: event.type, event_id: event.id, result });
    return { received: true, result };
  }
}
