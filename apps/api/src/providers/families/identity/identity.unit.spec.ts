import { createHmac } from 'node:crypto';
import { identityNidFamily as nid, parseEgyptianNid } from './nid';
import { identityOtpFamily as otp } from './otp';
import { MemoryOtpStore } from './otp-store';
import { build, fakeRuntime, run, T1, T2 } from '../../testing/harness';
import { computeSignature } from '../../core/webhook';

const NID = '29001010101011'; // structurally valid fake: born 1990-01-01, governorate 01
const PEPPER = 'p'.repeat(40);

describe('national id (FIXTURE_TESTED)', () => {
  it('structure: century, real date, governorate, gender; no future dates; no check-digit claim', () => {
    expect(parseEgyptianNid(NID)).toEqual({ valid: true, birthDate: '1990-01-01', governorateCode: '01', gender: 'M' });
    expect(parseEgyptianNid('30501010101021')).toMatchObject({ valid: true, birthDate: '2005-01-01', gender: 'F' });
    for (const bad of ['', '1234', '19001010101011', '29013010101011', '29002300101011', '29001019901011', '2900101010101a', '39901010101011']) expect(parseEgyptianNid(bad).valid).toBe(false);
  });
  it('partner: malformed ids never reach the vendor; request is signed with the idempotency key; statuses map; unknown status is BAD_RESPONSE', async () => {
    const mk = (json: unknown, status = 200) => build(nid.vendors.nid_partner, { baseUrl: 'https://nid.partner.test', apiKey: 'FAKE-KEY', signingSecret: 'fake-signing-secret' }, [{ url: '/v1/verifications', reply: { status, json } }]);
    const m = mk({ id: 'v_1', status: 'MATCH' });
    expect(await m.adapter.verifyNid({ idempotencyKey: 'k', nationalId: NID, fullNameAr: 'اختبار' })).toEqual({ result: 'MATCH', ref: 'v_1' });
    const req = m.ft.last(); expect(req.headers['x-api-key']).toBe('FAKE-KEY'); expect(req.headers['idempotency-key']).toBe('k'); // the service proxy passes the tenant-scoped derived key here
    expect(req.headers['x-signature']).toBe(createHmac('sha256', 'fake-signing-secret').update(req.body!).digest('hex'));
    expect(await m.adapter.verifyNid({ idempotencyKey: 'k', nationalId: '123' })).toEqual({ result: 'INVALID_FORMAT' }); expect(m.ft.calls).toHaveLength(1);
    expect((await mk({ id: 'v', status: 'NOT_FOUND' }).adapter.verifyNid({ idempotencyKey: 'k', nationalId: NID })).result).toBe('NOT_FOUND');
    await expect(mk({ status: 'MAYBE' }).adapter.verifyNid({ idempotencyKey: 'k', nationalId: NID })).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(mk({}, 503).adapter.verifyNid({ idempotencyKey: 'k', nationalId: NID })).rejects.toMatchObject({ retryable: true });
  });
  it('partner webhook: signed with timestamp, replayed ids are for the replay store, tampering and stale timestamps refused', () => {
    const { adapter } = build(nid.vendors.nid_partner, { baseUrl: 'https://nid.partner.test', apiKey: 'k', signingSecret: 'fake-signing-secret' }, []); const w = adapter as unknown as { parseWebhook(b: string, h: Record<string, string>): any };
    const body = JSON.stringify({ eventId: 'evt-1', type: 'verification.completed', id: 'v_1', tenantId: 'clinic-a' }); const ts = String(Math.floor(Date.now() / 1000));
    const h = { 'x-webhook-timestamp': ts, 'x-webhook-signature': computeSignature('hmac-sha256-prefixed', 'fake-signing-secret', `${ts}.${body}`) };
    expect(w.parseWebhook(body, h)).toMatchObject({ eventId: 'evt-1', tenantId: 'clinic-a' });
    expect(() => w.parseWebhook(body + ' ', h)).toThrow('BAD_SIGNATURE');
    const old = String(Math.floor(Date.now() / 1000) - 3600); expect(() => w.parseWebhook(body, { ...h, 'x-webhook-timestamp': old })).toThrow('BAD_SIGNATURE');
  });
  it('fixture and runtime: idempotent, SIMULATED, declines, not found, tenant isolation', async () => {
    const rt = fakeRuntime(); const a = nid.fixture.build({} as never); const i = { idempotencyKey: 'n1', nationalId: NID };
    expect(await run(rt, nid, nid.fixture, a, 'simulated', T1, 'verifyNid', i, () => a.verifyNid(i))).toMatchObject({ provenance: 'SIMULATED', value: { result: 'MATCH' } });
    await expect(run(rt, nid, nid.fixture, a, 'simulated', T1, 'verifyNid', i, () => a.verifyNid(i))).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST' });
    await expect(run(rt, nid, nid.fixture, a, 'simulated', T2, 'verifyNid', i, () => a.verifyNid(i))).resolves.toBeTruthy();
    expect((await a.verifyNid({ ...i, fullNameAr: 'x#decline' })).result).toBe('NO_MATCH'); expect((await a.verifyNid({ ...i, nationalId: '29001010101010' })).result).toBe('NOT_FOUND');
    expect(JSON.stringify(rt.audit.rows)).not.toContain(NID);
  });
});

describe('OTP (FIXTURE_TESTED)', () => {
  it('twilio verify: send, approved, denied, expired (404), max attempts (429 + 60202)', async () => {
    const v = { credentials: 'ACfake:faketoken', serviceSid: 'VA' + 'a'.repeat(32) };
    const mk = (check: object) => build(otp.vendors.twilio_verify, v, [{ url: '/Verifications', reply: { json: { sid: 'VE1', status: 'pending' } } }, { url: '/VerificationCheck', reply: check }]);
    const s = mk({ json: { status: 'approved' } });
    expect(await s.adapter.sendOtp({ idempotencyKey: 'k', phoneE164: '+201000000001' })).toMatchObject({ verificationRef: 'VE1' });
    expect(s.ft.last().headers.authorization).toBe(`Basic ${Buffer.from('ACfake:faketoken').toString('base64')}`); expect(s.ft.last().body).toContain('To=%2B201000000001');
    const c = { idempotencyKey: 'c', verificationRef: 'VE1', phoneE164: '+201000000001', code: '123456' };
    expect(await s.adapter.checkOtp(c)).toEqual({ status: 'APPROVED' });
    expect(await mk({ json: { status: 'pending' } }).adapter.checkOtp(c)).toEqual({ status: 'DENIED' });
    expect(await mk({ status: 404, json: { code: 20404 } }).adapter.checkOtp(c)).toEqual({ status: 'EXPIRED' });
    expect(await mk({ status: 429, json: { code: 60202 } }).adapter.checkOtp(c)).toEqual({ status: 'MAX_ATTEMPTS' });
    await expect(mk({ status: 429, json: { code: 20429 } }).adapter.checkOtp(c)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    await expect(s.adapter.sendOtp({ idempotencyKey: 'k', phoneE164: '0100' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });
  it('sms otp: code goes only to the SMS channel, hashed at rest, single use, expiry, lock after 5 wrong tries, bound to the phone', async () => {
    const store = new MemoryOtpStore(); const sent: string[] = []; let now = 1_700_000_000_000;
    const mk = () => build(otp.vendors.sms_otp, { otpPepper: PEPPER }, [], 'sandbox', undefined, undefined, { otpStore: store, sendSms: async (_t, text) => { sent.push(text); } }).adapter;
    const a = mk(); (a as any); const ctxNow = () => now; void ctxNow;
    const { verificationRef } = await a.sendOtp({ idempotencyKey: 'k', phoneE164: '+201000000001' }); const code = /(\d{6})/.exec(sent[0])![1];
    expect(JSON.stringify([...store.rows.values()])).not.toContain(code); expect(JSON.stringify([...store.rows.values()])).not.toContain('201000000001');
    expect(await a.checkOtp({ idempotencyKey: 'c', verificationRef, phoneE164: '+201000000002', code })).toEqual({ status: 'DENIED' }); // another phone
    expect(await a.checkOtp({ idempotencyKey: 'c', verificationRef, phoneE164: '+201000000001', code })).toEqual({ status: 'APPROVED' });
    expect(await a.checkOtp({ idempotencyKey: 'c', verificationRef, phoneE164: '+201000000001', code })).toEqual({ status: 'EXPIRED' }); // single use
    const b = await a.sendOtp({ idempotencyKey: 'k2', phoneE164: '+201000000001' }); const wrong = '000000' === /(\d{6})/.exec(sent[1])![1] ? '111111' : '000000'; let last: any;
    for (let n = 0; n < 5; n++) last = await a.checkOtp({ idempotencyKey: 'c', verificationRef: b.verificationRef, phoneE164: '+201000000001', code: wrong });
    expect(last).toEqual({ status: 'MAX_ATTEMPTS' }); expect(await a.checkOtp({ idempotencyKey: 'c', verificationRef: b.verificationRef, phoneE164: '+201000000001', code: /(\d{6})/.exec(sent[1])![1] })).toEqual({ status: 'MAX_ATTEMPTS' });
    expect(await a.checkOtp({ idempotencyKey: 'c', verificationRef: 'otp_unknown', phoneE164: '+201000000001', code: '123456' })).toEqual({ status: 'EXPIRED' });
    now += 0;
  });
  it('sms otp expires after 5 minutes and refuses to run without an SMS channel', async () => {
    const store = new MemoryOtpStore(); const sent: string[] = []; let clock = 1_700_000_000_000;
    const ctx = { mode: 'sandbox', environment: 'staging', values: { otpPepper: PEPPER }, transport: async () => { throw new Error('x'); }, stream: async () => { throw new Error('x'); }, http2: async () => { throw new Error('x'); }, now: () => clock, extra: { otpStore: store, sendSms: async (_t: string, text: string) => { sent.push(text); } } };
    const a = otp.vendors.sms_otp.build(ctx as never); const r = await a.sendOtp({ idempotencyKey: 'k', phoneE164: '+201000000001' }); clock += 5 * 60_000 + 1;
    expect(await a.checkOtp({ idempotencyKey: 'c', verificationRef: r.verificationRef, phoneE164: '+201000000001', code: /(\d{6})/.exec(sent[0])![1] })).toEqual({ status: 'EXPIRED' });
    const bare = otp.vendors.sms_otp.build({ ...ctx, extra: {} } as never); await expect(bare.sendOtp({ idempotencyKey: 'k', phoneE164: '+201000000001' })).rejects.toMatchObject({ code: 'NOT_CONFIGURED' }); expect((await bare.health()).ok).toBe(false);
  });
  it('fixture codes', async () => {
    const a = otp.fixture.build({} as never); const c = (code: string) => a.checkOtp({ idempotencyKey: 'c', verificationRef: 'r', phoneE164: '+201000000001', code });
    expect((await c('000000')).status).toBe('APPROVED'); expect((await c('111111')).status).toBe('EXPIRED'); expect((await c('222222')).status).toBe('MAX_ATTEMPTS'); expect((await c('123456')).status).toBe('DENIED');
    await expect(a.sendOtp({ idempotencyKey: 'k', phoneE164: '+201000000001#timeout' })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});
