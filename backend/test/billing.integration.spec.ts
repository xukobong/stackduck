import 'reflect-metadata';
import crypto from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { BachsService } from '../src/billing/bachs.service';

const databaseUrl = process.env.TEST_DATABASE_URL;
const integration = databaseUrl ? describe : describe.skip;

const SECRET = 'whsec_test_' + crypto.randomBytes(8).toString('hex');
const MONTHLY = 'prod_test_monthly';
const YEARLY = 'prod_test_yearly';
// Unique per run, so a reused test database never holds these ids already.
const RUN = crypto.randomBytes(4).toString('hex');
const SUB = `sub_${RUN}`;
const CUSTOMER = `cust_${RUN}`;

integration('Bachs billing', () => {
  let app: INestApplication;
  let base: string;
  let token: string;
  let userId: string;
  let email: string;
  let bachs: BachsService;
  const create = jest.fn();
  const portal = jest.fn();

  const request = async (path: string, method = 'GET', payload?: unknown) => {
    const response = await fetch(base + path, {
      method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    return { status: response.status, body: await response.json() as any };
  };

  const deliver = async (event: unknown, secret = SECRET) => {
    const body = JSON.stringify(event);
    const t = Math.floor(Date.now() / 1000);
    const v1 = crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex');
    const response = await fetch(base + '/v1/billing/webhooks', {
      method: 'POST', body, headers: { 'Content-Type': 'application/json', 'X-Bachs-Signature-V2': `t=${t},v1=${v1}` },
    });
    return { status: response.status, body: await response.json() as any };
  };

  let n = 0;
  const subEvent = (type: string, at: string, data: Record<string, unknown> = {}) => ({
    id: `evt_${++n}_${crypto.randomBytes(4).toString('hex')}`,
    type, created_at: at, organization_id: 'acct_test',
    data: {
      subscription_id: SUB, product_id: MONTHLY, status: 'active',
      customer: { customer_id: CUSTOMER, email },
      current_period_end: '2027-01-23T00:00:00Z', cancel_at_period_end: false,
      metadata: { user_id: userId }, ...data,
    },
  });

  const savedEnv = { ...process.env };

  beforeAll(async () => {
    if (!new URL(databaseUrl!).pathname.startsWith('/stackduck_test_')) {
      throw new Error('Integration tests require a disposable database named stackduck_test_*.');
    }
    Object.assign(process.env, {
      DATABASE_URL: databaseUrl, DATABASE_SSL: 'false', NODE_ENV: 'test',
      REQUIRE_TIMESCALE: process.env.TEST_REQUIRE_TIMESCALE ?? 'false', RESEND_API_KEY: '',
      JWT_ACCESS_SECRET: crypto.randomBytes(48).toString('hex'),
      CREDENTIALS_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'),
      PUBLIC_APP_URL: 'https://stackduck.example',
      BILLING_ENFORCED: 'true', BACHS_API_KEY: 'sk_sandbox_test', BACHS_WEBHOOK_SECRET: SECRET,
      BACHS_PRO_MONTHLY: MONTHLY, BACHS_PRO_YEARLY: YEARLY,
    });
    const { createApiApp } = await import('../src/bootstrap');
    app = await createApiApp();
    app.useLogger(false);
    await app.listen(0, '127.0.0.1');
    base = await app.getUrl();
    bachs = app.get(BachsService);
    // No network: checkout and the portal go to stubs.
    jest.spyOn(bachs, 'bachs').mockReturnValue({ checkoutSessions: { create }, customerPortal: { createSession: portal } } as any);
    email = 'billing-' + crypto.randomUUID() + '@example.com';
    const register = await request('/v1/auth/register', 'POST', { email, password: 'test-password-123', consent: true });
    expect(register.status).toBe(201);
    token = register.body.accessToken;
    userId = (await request('/v1/auth/me')).body.user?.id ?? (await app.get(DataSource).query('SELECT id FROM users WHERE email = $1', [email]))[0].id;
  });

  afterAll(async () => {
    await app?.close();
    process.env = savedEnv;
  });

  it('offers both Pro plans and enforces billing', async () => {
    const plans = await request('/v1/billing/plans');
    expect(plans.body.billingEnforced).toBe(true);
    expect(plans.body.plans.map((p: any) => p.offered)).toEqual([true, true]);
    expect(JSON.stringify(plans.body)).not.toContain(MONTHLY);
    expect((await request('/v1/billing/me')).body.plan).toBe('free');
  });

  it('starts checkout for the signed-in user with their id in metadata', async () => {
    create.mockResolvedValueOnce({ checkout_id: 'chk_1', checkout_url: 'https://checkout.bachs.io/c/test' });
    const res = await request('/v1/billing/checkout', 'POST', { tier: 'pro', period: 'yearly' });
    expect(res.status).toBe(201);
    expect(res.body.checkoutUrl).toBe('https://checkout.bachs.io/c/test');
    const input = create.mock.calls[0][0];
    expect(input.product_cart).toEqual([{ product_id: YEARLY, quantity: 1 }]);
    expect(input.customer.email).toBe(email);
    expect(input.metadata.user_id).toBe(userId);
    expect(input.success_url).toBe('https://stackduck.example/billing/success');
  });

  it('has no portal before a subscription exists', async () => {
    expect((await request('/v1/billing/portal', 'POST')).status).toBe(400);
  });

  it('rejects a webhook with a bad signature', async () => {
    const res = await deliver(subEvent('customer.subscription.created', new Date().toISOString()), 'whsec_wrong');
    expect(res.status).toBe(400);
    expect((await request('/v1/billing/me')).body.plan).toBe('free');
  });

  it('gives Pro from customer.subscription.created and ignores a redelivery', async () => {
    const created = subEvent('customer.subscription.created', '2026-12-23T10:00:00Z');
    expect((await deliver(created)).body.result).toBe('applied');
    expect((await deliver(created)).body.result).toBe('duplicate');
    const me = (await request('/v1/billing/me')).body;
    expect(me.plan).toBe('pro');
    expect(me.historyDays).toBe(365);
    expect(me.subscription).toMatchObject({ status: 'active', period: 'monthly', cancelAtPeriodEnd: false });
  });

  it('refuses a second checkout while Pro is active, and opens the portal', async () => {
    expect((await request('/v1/billing/checkout', 'POST', { tier: 'pro', period: 'monthly' })).status).toBe(409);
    portal.mockResolvedValueOnce({ id: 'psn_1', url: 'https://portal.bachs.io/s/test' });
    const res = await request('/v1/billing/portal', 'POST');
    expect(res.body.portalUrl).toBe('https://portal.bachs.io/s/test');
    expect(portal).toHaveBeenCalledWith(CUSTOMER);
  });

  it('keeps Pro through a scheduled cancellation and skips older events', async () => {
    const later = subEvent('customer.subscription.updated', '2026-12-23T12:00:00Z', { cancel_at_period_end: true });
    expect((await deliver(later)).body.result).toBe('applied');
    const older = subEvent('customer.subscription.updated', '2026-12-23T11:00:00Z', { status: 'past_due' });
    expect((await deliver(older)).body.result).toBe('stale');
    const me = (await request('/v1/billing/me')).body;
    expect(me.plan).toBe('pro');
    expect(me.subscription).toMatchObject({ status: 'active', cancelAtPeriodEnd: true });
  });

  it('finds the user by saved customer id when metadata is missing, and removes Pro on deletion', async () => {
    const deleted = subEvent('customer.subscription.deleted', '2026-12-23T13:00:00Z', { status: 'canceled', metadata: {} });
    expect((await deliver(deleted)).body.result).toBe('applied');
    const me = (await request('/v1/billing/me')).body;
    expect(me.plan).toBe('free');
    expect(me.subscription.status).toBe('canceled');
  });

  it('records events for unknown customers without failing the delivery', async () => {
    const stranger = subEvent('customer.subscription.created', '2026-12-23T14:00:00Z', {
      subscription_id: `sub_other_${RUN}`, customer: { customer_id: `cust_other_${RUN}`, email: 'nobody@example.com' }, metadata: {},
    });
    const res = await deliver(stranger);
    expect(res.status).toBe(200);
    expect(res.body.result).toBe('unmatched');
  });
});
