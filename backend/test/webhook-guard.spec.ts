import 'reflect-metadata';
import { createHmac } from 'node:crypto';
import { WebhookGuard } from '../src/ingest/webhook.guard';

/** A bad request must never be able to switch a project's monitoring off. */
describe('webhook ingest guard', () => {
  const secret = 'whsec_real';
  const body = Buffer.from('{"metricType":"custom","key":"k","value":1}');
  let conn: any;
  let project: any;
  let connectors: any;
  let guard: WebhookGuard;

  const ctx = (signature: string, ts = String(Math.floor(Date.now() / 1000))) => {
    const req: any = { params: { connectorId: 'conn_1' }, body, headers: { 'x-stackduck-signature': signature, 'x-stackduck-timestamp': ts } };
    return { req, context: { switchToHttp: () => ({ getRequest: () => req }) } as any };
  };
  const sign = (ts: string) => createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');

  beforeEach(() => {
    conn = { id: 'conn_1', projectId: 'p1', type: 'generic-webhook', status: 'connected', credentialsEnc: 'enc' };
    project = { id: 'p1', status: 'active' };
    connectors = { findOne: jest.fn(async () => conn), update: jest.fn(async () => ({})) };
    guard = new WebhookGuard(connectors, { findOne: jest.fn(async () => project) } as any, { decrypt: () => secret } as any, { event: jest.fn() } as any);
  });

  it('rejects a bad signature without disabling the connector', async () => {
    await expect(guard.canActivate(ctx('deadbeef').context)).rejects.toMatchObject({ response: { error: { code: 'bad_signature' } } });
    const patch = connectors.update.mock.calls[0][1];
    expect(patch.status).toBeUndefined();
    expect(patch.lastError).toMatch(/invalid signature/);
  });

  it('still accepts verified events for a connector previously marked error', async () => {
    conn.status = 'error';
    const ts = String(Math.floor(Date.now() / 1000));
    expect(await guard.canActivate(ctx(sign(ts), ts).context)).toBe(true);
  });

  it('disables ingest only for archived projects', async () => {
    project.status = 'archived';
    const ts = String(Math.floor(Date.now() / 1000));
    await expect(guard.canActivate(ctx(sign(ts), ts).context)).rejects.toMatchObject({ response: { error: { code: 'connector_disabled' } } });
  });
});
