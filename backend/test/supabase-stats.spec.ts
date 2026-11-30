import 'reflect-metadata';
import { SupabaseConnector } from '../src/connectors/providers/supabase.connector';

describe('Supabase least-privilege stats mode', () => {
  const creds = { url: 'https://abc.supabase.co', mode: 'stats_function', anonKey: 'anon', statsToken: 't'.repeat(43) };
  const connector = new SupabaseConnector({ decrypt: () => JSON.stringify(creds) } as any);
  const realFetch = global.fetch;
  afterEach(() => { global.fetch = realFetch; });

  const respond = (status: number, body: unknown) => {
    const fn = jest.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }));
    global.fetch = fn as any;
    return fn;
  };

  it('calls the RPC with the anon key and token and maps counts to metrics', async () => {
    const fetch = respond(200, { total_users: 40, signups: 6, active_users: 20 });
    const since = new Date('2026-11-29T00:00:00Z');
    const events = await connector.fetchMetrics('enc', 'p', 'c', since);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://abc.supabase.co/rest/v1/rpc/stackduck_user_stats');
    expect((init.headers as Record<string, string>).apikey).toBe('anon');
    expect(JSON.parse(init.body as string)).toEqual({ token: creds.statsToken, since: since.toISOString() });
    expect(events.map((e) => [e.key, e.value])).toEqual([['total_users', 40], ['signups', 6], ['active_users', 20]]);
  });

  it.each([
    [404, {}, 'wasn’t found'],
    [401, { message: 'invalid stackduck token' }, 'rejected the token'],
    [401, { message: 'Invalid API key' }, 'rejected the anon key'],
  ])('health check explains a %s', async (status, body, text) => {
    respond(status as number, body);
    const r = await connector.healthCheck('enc');
    expect(r.ok).toBe(false);
    expect(r.detail).toContain(text);
  });

  it('refuses a malformed answer instead of writing NaN', async () => {
    respond(200, { total_users: 'lots' });
    await expect(connector.fetchMetrics('enc', 'p', 'c', new Date())).rejects.toThrow('unexpected shape');
  });
});
