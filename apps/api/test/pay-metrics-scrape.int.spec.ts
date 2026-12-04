import { createCtx, TestCtx } from './harness';

/**
 * WS4 (founder approved, coordinator option A): a machine on the kx-test host reads the pay metrics snapshot with a token that can read nothing else.
 * GET /api/v1/pay/metrics.prom: unset token = 404 (the route does not exist), missing or wrong = 401 with no detail, right = the same Prometheus text as the ops route.
 */
describe('Kiorly Pay metrics scrape route (token-scoped)', () => {
  let c: TestCtx;
  const TOKEN = 'pmt_scrape_test_token_0123456789abcdef'; // test value only
  const PATH = '/api/v1/pay/metrics.prom';
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { delete process.env.PAY_METRICS_TOKEN; await c.close(); });
  afterEach(() => { delete process.env.PAY_METRICS_TOKEN; });
  beforeEach(async () => { await c.prisma.$executeRawUnsafe(`DELETE FROM "RateLimitBucket" WHERE "key" LIKE 'pms:%'`); });

  it('unset token: 404, the route does not exist (fail closed)', async () => {
    const r = await c.http().get(PATH).set('authorization', `Bearer ${TOKEN}`).expect(404);
    expect(r.text).not.toContain('kiorly_pay');
  });

  it('a token shorter than 32 characters counts as unset (404)', async () => {
    process.env.PAY_METRICS_TOKEN = 'short';
    await c.http().get(PATH).set('authorization', 'Bearer short').expect(404);
  });

  it('missing or wrong token: 401 with no detail; right token: 200 with the ops metric names', async () => {
    process.env.PAY_METRICS_TOKEN = TOKEN;
    const none = await c.http().get(PATH).expect(401);
    const wrong = await c.http().get(PATH).set('authorization', `Bearer ${TOKEN}x`).expect(401);
    const scheme = await c.http().get(PATH).set('authorization', `Basic ${TOKEN}`).expect(401);
    for (const r of [none, wrong, scheme]) { expect(r.text).toContain('UNAUTHORIZED'); expect(r.text).not.toMatch(/PAY_METRICS_TOKEN|length|expected/i); expect(r.text).not.toContain(TOKEN); expect(r.text).not.toContain('kiorly_pay'); }
    const ok = await c.http().get(PATH).set('authorization', `Bearer ${TOKEN}`).expect(200);
    expect(ok.headers['content-type']).toContain('text/plain');
    for (const name of ['kiorly_pay_ledger_imbalance_minor', 'kiorly_pay_unknown_attempts', 'kiorly_pay_webhook_invalid_signatures_total']) expect(ok.text).toContain(name);
    const ops = await c.as('ops_scrape', { roles: ['ops_admin'] });
    const fromOps = await c.http().get('/api/v1/admin/payments/metrics.prom').set(ops).expect(200);
    const names = (t: string) => t.split('\n').filter((l) => l.startsWith('# TYPE')).sort();
    expect(names(ok.text)).toEqual(names(fromOps.text)); // same metric names as the ops route
  });

  it('the token opens nothing else: ops routes and the JSON metrics still need a human ops session', async () => {
    process.env.PAY_METRICS_TOKEN = TOKEN;
    for (const p of ['/api/v1/admin/payments/metrics.prom', '/api/v1/admin/payments/metrics']) {
      const r = await c.http().get(p).set('authorization', `Bearer ${TOKEN}`);
      expect(r.status).toBe(401);
    }
    await c.http().post(PATH).set('authorization', `Bearer ${TOKEN}`).expect(404); // GET only
  });

  it('rate-limited: after 10 refused tokens the client gets 429 before any check, even with the right token; the log never holds the token', async () => {
    process.env.PAY_METRICS_TOKEN = TOKEN;
    const logged: string[] = [];
    const spy = jest.spyOn(require('@nestjs/common').Logger.prototype, 'warn').mockImplementation((...a: unknown[]) => { logged.push(a.map(String).join(' ')); });
    try {
      for (let i = 0; i < 10; i++) await c.http().get(PATH).set('authorization', `Bearer wrong-${i}-${TOKEN}`).expect(401);
      const r = await c.http().get(PATH).set('authorization', `Bearer ${TOKEN}`).expect(429);
      expect(r.text).toContain('RATE_LIMITED');
    } finally { spy.mockRestore(); }
    expect(logged.join('\n')).not.toContain(TOKEN);
    expect(logged.some((l) => l.includes('metrics scrape refused'))).toBe(true);
  });
});
