import { fullJitterDelay, withRetry } from './retry';
import { CircuitBreaker } from './breaker';
import { ProviderCallError, type AdapterMeta } from './types';
import { sanitizeAudit } from './audit';
import { assertSignedWebhook, computeSignature } from './webhook';
import { assertLive } from './runtime';
import { fakeRuntime, T1, T2 } from '../testing/harness';
import { adapterMeta } from './family';
import { scenarioOf } from './scenario';
import { vendorHttp } from './transport';
import { FixtureTransport } from '../testing/fixture-transport';

const vendor = adapterMeta('x', 'v1', 'V', 'vendor', 'test'); const fixture = adapterMeta('x', 'fixture', 'F', 'fixture', 'test');
const inv = (rt: ReturnType<typeof fakeRuntime>, meta: AdapterMeta, mode: 'simulated' | 'sandbox' | 'live', key: string | undefined, fn: (k: string) => Promise<unknown>, ctx = T1, env: 'staging' | 'prod' = mode === 'live' ? 'prod' : 'staging') =>
  rt.runtime.invoke({ meta, mode, environment: env, ctx, operation: 'op', idempotencyKey: key }, fn);

describe('retry with full jitter', () => {
  it('delay is random within [0, min(cap, base*2^n))', () => {
    expect(fullJitterDelay(0, 200, 4000, () => 0)).toBe(0); expect(fullJitterDelay(3, 200, 4000, () => 0.999)).toBe(1598); expect(fullJitterDelay(10, 200, 4000, () => 0.999)).toBe(3996);
  });
  it('retries retryable errors then succeeds; stops at non-retryable', async () => {
    let n = 0; const sleeps: number[] = [];
    const r = await withRetry(async () => { if (++n < 3) throw new ProviderCallError('TIMEOUT', true); return 'ok'; }, { maxRetries: 3, baseMs: 100, capMs: 1000, random: () => 0.5, sleep: async (m) => { sleeps.push(m); }, isRetryable: (e) => (e as ProviderCallError).retryable });
    expect(r).toEqual({ value: 'ok', attempts: 3 }); expect(sleeps).toEqual([50, 100]);
    n = 0; await expect(withRetry(async () => { n++; throw new ProviderCallError('REJECTED', false); }, { maxRetries: 3, baseMs: 1, capMs: 1, sleep: async () => undefined, isRetryable: (e) => (e as ProviderCallError).retryable })).rejects.toMatchObject({ code: 'REJECTED' }); expect(n).toBe(1);
  });
});

describe('circuit breaker', () => {
  it('opens after the threshold of transient failures, probes after the cooldown, ignores rejections', async () => {
    let t = 0; const b = new CircuitBreaker('b', { threshold: 2, cooldownMs: 100, now: () => t });
    const fail = (retry: boolean) => b.exec(async () => { throw new ProviderCallError(retry ? 'TIMEOUT' : 'REJECTED', retry); }).catch((e) => e);
    await fail(false); await fail(false); expect(b.snapshot().state).toBe('CLOSED');
    await fail(true); await fail(true); expect(b.snapshot().state).toBe('OPEN');
    expect(await fail(true)).toMatchObject({ code: 'CIRCUIT_OPEN' });
    t = 200; expect(await b.exec(async () => 'up')).toBe('up'); expect(b.snapshot().state).toBe('CLOSED');
  });
});

describe('runtime', () => {
  it('stamps provenance: vendor sandbox = SANDBOX, vendor live = LIVE, fixture = SIMULATED; only LIVE passes assertLive', async () => {
    const rt = fakeRuntime();
    const a = await inv(rt, fixture, 'simulated', 'k1', async () => 1); expect(a).toMatchObject({ provenance: 'SIMULATED', fidelity: 'FIXTURE_TESTED', realProviderVerified: false }); expect(() => assertLive(a)).toThrow();
    const b = await inv(rt, vendor, 'sandbox', 'k2', async () => 1); expect(b.provenance).toBe('SANDBOX'); expect(() => assertLive(b)).toThrow();
    const c = await inv(rt, vendor, 'live', 'k3', async () => 1); expect(c.provenance).toBe('LIVE'); expect(assertLive(c).value).toBe(1);
  });
  it('never lets a fixture run as live, a sandbox run in prod or a vendor adapter run as simulated', async () => {
    const rt = fakeRuntime(); let called = 0; const f = async () => { called++; return 1; };
    await expect(inv(rt, fixture, 'live', 'k', f)).rejects.toMatchObject({ code: 'FIXTURE_ADAPTER_IN_LIVE' });
    await expect(inv(rt, vendor, 'sandbox', 'k', f, T1, 'prod')).rejects.toMatchObject({ code: 'SANDBOX_ADAPTER_IN_PROD' });
    await expect(inv(rt, vendor, 'simulated', 'k', f)).rejects.toMatchObject({ code: 'NOT_CONFIGURED' });
    await expect(inv(rt, vendor, 'sandbox', undefined, f)).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    expect(called).toBe(0); expect(rt.audit.rows.every((r) => r.outcome === 'REJECTED')).toBe(true);
  });
  it('retries with the SAME derived idempotency key, audits once with attempts, and a repeat of the key is a duplicate', async () => {
    const rt = fakeRuntime(); const keys: string[] = [];
    const r = await inv(rt, vendor, 'sandbox', 'biz-1', async (k) => { keys.push(k); if (keys.length < 3) throw new ProviderCallError('TIMEOUT', true); return { ref: 'ref_1' }; });
    expect(r.attempts).toBe(3); expect(new Set(keys).size).toBe(1); expect(keys[0]).toMatch(/^kx_[0-9a-f]{32}$/); expect(keys[0]).not.toContain('biz-1');
    expect(rt.sleeps).toHaveLength(2); expect(rt.audit.rows).toHaveLength(1); expect(rt.audit.rows[0]).toMatchObject({ outcome: 'OK', attempts: 3, direction: 'OUTBOUND', provenance: 'SANDBOX' });
    await expect(inv(rt, vendor, 'sandbox', 'biz-1', async () => 1)).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST' });
    expect(rt.audit.rows[1]).toMatchObject({ outcome: 'DUPLICATE' });
  });
  it('a failed call may be retried by the caller with the same key (FAILED is not final)', async () => {
    const rt = fakeRuntime(); await expect(inv(rt, vendor, 'sandbox', 'k', async () => { throw new ProviderCallError('REJECTED', false, 422); })).rejects.toMatchObject({ code: 'REJECTED' });
    await expect(inv(rt, vendor, 'sandbox', 'k', async () => 'ok')).resolves.toMatchObject({ value: 'ok' });
  });
  it('tenant isolation: the same business key under another tenant is a different call with a different vendor key', async () => {
    const rt = fakeRuntime(); const ks: string[] = [];
    await inv(rt, vendor, 'sandbox', 'same', async (k) => { ks.push(k); return 1; }, T1); await inv(rt, vendor, 'sandbox', 'same', async (k) => { ks.push(k); return 1; }, T2);
    expect(ks[0]).not.toBe(ks[1]); expect(rt.audit.rows.map((r) => r.tenantId)).toEqual(['tenant-a', 'tenant-b']);
    await expect(inv(rt, vendor, 'sandbox', 'same', async () => 1, T1)).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST' });
  });
  it('opens the breaker after repeated outages and answers CIRCUIT_OPEN without calling the vendor', async () => {
    const rt = fakeRuntime({ threshold: 2 }); let calls = 0; const bad = async () => { calls++; throw new ProviderCallError('PROVIDER_UNAVAILABLE', true, 503); };
    await inv(rt, vendor, 'sandbox', 'a', bad).catch(() => 0); await inv(rt, vendor, 'sandbox', 'b', bad).catch(() => 0); const before = calls;
    await expect(inv(rt, vendor, 'sandbox', 'c', bad)).rejects.toMatchObject({ code: 'CIRCUIT_OPEN' }); expect(calls).toBe(before);
    expect(rt.audit.rows.at(-1)).toMatchObject({ outcome: 'CIRCUIT_OPEN' });
  });
});

describe('audit sanitiser', () => {
  it('keeps tokens and replaces anything that could carry PHI, a URL or an email', () => {
    const s = sanitizeAudit({ direction: 'OUTBOUND', family: 'kyc', adapterId: 'onfido', mode: 'sandbox', provenance: 'SANDBOX', operation: 'verify', tenantId: 'a@b.com', outcome: 'ERROR', errorCode: 'https://x.test/?key=1', vendorRef: 'Ahmed Samy 29001010101010', attempts: 3, durationMs: -5 });
    expect(s).toMatchObject({ tenantId: '[unsafe]', errorCode: '[unsafe]', vendorRef: '[unsafe]', attempts: 3, durationMs: 0, family: 'kyc' });
  });
});

describe('webhook signatures', () => {
  const body = '{"id":"e1"}';
  it('verifies each scheme, rejects tampering and stale timestamps', () => {
    for (const scheme of ['hmac-sha256-hex', 'hmac-sha256-base64', 'hmac-sha256-prefixed', 'hmac-sha1-base64'] as const) {
      const sig = computeSignature(scheme, 's3cret-test', body);
      expect(() => assertSignedWebhook({ scheme, secret: 's3cret-test', rawBody: body, headers: { 'x-sig': sig }, signatureHeader: 'x-sig' })).not.toThrow();
      expect(() => assertSignedWebhook({ scheme, secret: 's3cret-test', rawBody: body + ' ', headers: { 'x-sig': sig }, signatureHeader: 'x-sig' })).toThrow('BAD_SIGNATURE');
      expect(() => assertSignedWebhook({ scheme, secret: '', rawBody: body, headers: { 'x-sig': sig }, signatureHeader: 'x-sig' })).toThrow();
    }
    const sig = computeSignature('hmac-sha256-hex', 'k-test', `1700000000.${body}`);
    const h = { 'x-sig': sig, 'x-ts': '1700000000' };
    expect(() => assertSignedWebhook({ scheme: 'hmac-sha256-hex', secret: 'k-test', rawBody: body, headers: h, signatureHeader: 'x-sig', timestampHeader: 'x-ts', signedPrefixFromTimestamp: true, nowSec: 1700000100 })).not.toThrow();
    expect(() => assertSignedWebhook({ scheme: 'hmac-sha256-hex', secret: 'k-test', rawBody: body, headers: h, signatureHeader: 'x-sig', timestampHeader: 'x-ts', signedPrefixFromTimestamp: true, nowSec: 1700001000 })).toThrow('BAD_SIGNATURE');
  });
});

describe('scenarios and vendor http', () => {
  it('reads the trigger after #', () => { expect(scenarioOf('abc#decline')).toBe('decline'); expect(scenarioOf('abc')).toBe('ok'); expect(scenarioOf(undefined, 'x#flaky')).toBe('flaky'); });
  it('maps HTTP failures to retryable or not and parses JSON', async () => {
    const ft = new FixtureTransport([{ url: '/ok', reply: { json: { a: 1 } } }, { url: '/busy', reply: { status: 503 } }, { url: '/deny', reply: { status: 401 } }, { url: '/junk', reply: { body: '<html>' } }, { url: '/limit', reply: { status: 429 } }]);
    const call = vendorHttp({ transport: ft.transport, baseUrl: 'https://v.test/' });
    expect((await call({ path: '/ok' })).json).toEqual({ a: 1 });
    await expect(call({ path: '/busy' })).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE', retryable: true });
    await expect(call({ path: '/limit' })).rejects.toMatchObject({ code: 'RATE_LIMITED', retryable: true });
    await expect(call({ path: '/deny' })).rejects.toMatchObject({ code: 'UNAUTHORIZED', retryable: false });
    await expect(call({ path: '/junk' })).rejects.toMatchObject({ code: 'BAD_RESPONSE', retryable: false });
  });
});
