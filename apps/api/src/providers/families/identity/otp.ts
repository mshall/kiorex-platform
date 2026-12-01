import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';
import { MemoryOtpStore } from './otp-store';

/** One-time-code port. A code is never returned to the caller: it reaches the person only through the SMS channel (or the vendor). The phone number is E.164 and only ever sent to the configured vendor / SMS channel. */
export type OtpCheck = 'APPROVED' | 'DENIED' | 'EXPIRED' | 'MAX_ATTEMPTS';
export interface OtpSendInput extends Idem { phoneE164: string; locale?: 'ar' | 'en' }
export interface OtpCheckInput extends Idem { verificationRef: string; phoneE164: string; code: string }
export interface OtpPort extends ProviderPort { sendOtp(i: OtpSendInput): Promise<{ verificationRef: string; expiresInSec: number }>; checkOtp(i: OtpCheckInput): Promise<{ status: OtpCheck }> }
const E164 = /^\+[1-9]\d{7,14}$/; const CODE = /^\d{6}$/;
const need = (ok: boolean) => { if (!ok) throw new ProviderCallError('INVALID_REQUEST'); };

const fixture: AdapterDef<OtpPort> = {
  meta: adapterMeta('identity_otp', 'fixture', 'Deterministic OTP fixture', 'fixture', 'Code 000000 approves, 111111 is expired, 222222 is locked, anything else is denied; phone ending #timeout etc. scenarios'),
  build: () => { const gate = new ScenarioGate(); return {
    async sendOtp(i) { need(E164.test(i.phoneE164.split('#')[0])); gate.enter(scenarioOf(i.phoneE164), i.idempotencyKey); return { verificationRef: `fx_${i.idempotencyKey.slice(0, 12)}`, expiresInSec: 300 }; },
    async checkOtp(i) { need(CODE.test(i.code)); return { status: i.code === '000000' ? 'APPROVED' : i.code === '111111' ? 'EXPIRED' : i.code === '222222' ? 'MAX_ATTEMPTS' : 'DENIED' }; },
    health: async () => ({ ok: true }),
  }; },
};

const twilio: AdapterDef<OtpPort> = {
  meta: adapterMeta('identity_otp', 'twilio_verify', 'Twilio Verify v2', 'vendor', 'POST /v2/Services/{sid}/Verifications (To, Channel) and /VerificationCheck (To, Code) with basic auth; status pending / approved; HTTP 404 = expired or unknown; error 60202 = max check attempts (Twilio Verify docs)'),
  build: (c) => {
    const auth = `Basic ${Buffer.from(c.values.credentials).toString('base64')}`; const svc = `/v2/Services/${c.values.serviceSid}`;
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl || 'https://verify.twilio.com', headers: () => ({ authorization: auth }) });
    return {
      async sendOtp(i) { need(E164.test(i.phoneE164)); const r = await call({ method: 'POST', path: `${svc}/Verifications`, form: { To: i.phoneE164, Channel: 'sms', Locale: i.locale ?? 'en' }, idempotencyKey: i.idempotencyKey }); if (typeof r.json?.sid !== 'string') throw new ProviderCallError('BAD_RESPONSE'); return { verificationRef: r.json.sid, expiresInSec: 600 }; },
      async checkOtp(i) {
        need(E164.test(i.phoneE164) && CODE.test(i.code));
        try { const r = await call({ method: 'POST', path: `${svc}/VerificationCheck`, form: { To: i.phoneE164, Code: i.code } }); return { status: r.json?.status === 'approved' ? 'APPROVED' : 'DENIED' }; }
        catch (e) { if (e instanceof ProviderCallError) { if (e.status === 404) return { status: 'EXPIRED' }; if (e.status === 429 && e.vendorRef === '60202') return { status: 'MAX_ATTEMPTS' }; } throw e; }
      },
      async health() { try { await call({ path: svc }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

const TTL_MS = 5 * 60_000; const MAX_ATTEMPTS = 5;
const hmac = (pepper: string, v: string) => createHmac('sha256', pepper).update(v).digest('hex');
const same = (a: string, b: string) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
/** Kiorex-generated codes: 6 digits from a CSPRNG, stored only as a peppered hash bound to the phone, 5 minutes, 5 attempts then locked, single use. Sent through the existing SMS channel (`extra.sendSms`). Tenant comes from the stored ledger scope. */
const smsOtp: AdapterDef<OtpPort> = {
  meta: adapterMeta('identity_otp', 'sms_otp', 'Kiorex-generated OTP over the SMS channel', 'vendor', 'Own implementation: CSPRNG code, peppered hash at rest, expiry, attempt lock, single use; delivery through the configured SMS channel'),
  build: (c) => {
    const store = c.extra.otpStore ?? new MemoryOtpStore(); const pepper = c.values.otpPepper; const scope = 'otp';
    return {
      async sendOtp(i) {
        need(E164.test(i.phoneE164)); if (!c.extra.sendSms) throw new ProviderCallError('NOT_CONFIGURED');
        const ref = `otp_${randomUUID()}`; const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
        await store.create(scope, hmac(pepper, ref), { phoneHash: hmac(pepper, i.phoneE164), codeHash: hmac(pepper, `${ref}:${code}`), attempts: 0, state: 'PENDING', expiresAt: c.now() + TTL_MS });
        await c.extra.sendSms(i.phoneE164, i.locale === 'ar' ? `رمز التحقق من كيوركس: ${code}` : `Your Kiorex verification code: ${code}`, i.idempotencyKey);
        return { verificationRef: ref, expiresInSec: TTL_MS / 1000 };
      },
      async checkOtp(i) {
        need(E164.test(i.phoneE164) && CODE.test(i.code)); const k = hmac(pepper, i.verificationRef); const r = await store.get(scope, k);
        if (!r || r.state === 'EXPIRED' || r.state === 'APPROVED' || c.now() > r.expiresAt) { if (r && r.state === 'PENDING') await store.update(scope, k, { state: 'EXPIRED' }); return { status: 'EXPIRED' }; }
        if (r.state === 'LOCKED' || r.attempts >= MAX_ATTEMPTS) return { status: 'MAX_ATTEMPTS' };
        const ok = same(r.phoneHash, hmac(pepper, i.phoneE164)) && same(r.codeHash, hmac(pepper, `${i.verificationRef}:${i.code}`));
        if (ok) { await store.update(scope, k, { state: 'APPROVED', attempts: r.attempts + 1 }); return { status: 'APPROVED' }; }
        const attempts = r.attempts + 1; await store.update(scope, k, { attempts, state: attempts >= MAX_ATTEMPTS ? 'LOCKED' : 'PENDING' }); return { status: attempts >= MAX_ATTEMPTS ? 'MAX_ATTEMPTS' : 'DENIED' };
      },
      async health() { return { ok: !!pepper && pepper.length >= 32 && !!c.extra.sendSms, code: !c.extra.sendSms ? 'SMS_CHANNEL_NOT_WIRED' : pepper && pepper.length >= 32 ? undefined : 'WEAK_PEPPER' }; },
    };
  },
};
export const identityOtpFamily: FamilyDef<OtpPort> = {
  family: 'identity_otp', channel: 'identity_otp', label: 'One-time codes (OTP)', fixture, vendors: { twilio_verify: twilio, sms_otp: smsOtp }, readOnly: ['health'],
  probe: (p) => p.sendOtp({ idempotencyKey: `probe-${Date.now()}`, phoneE164: '+201000000001' }),
};
