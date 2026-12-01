import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';
import { assertSignedWebhook, type InboundEvent } from '../../core/webhook';
import type { WebhookCapable } from '../../core/webhook-port';

/**
 * KYC and provider-licence verification (E09). Two ports on two channels. NOTHING HERE APPROVES ANYONE: results are RECOMMENDATIONS (`CLEAR | REVIEW | REJECT`) and `decisionRequired` is always true:
 * the approval of a provider remains a human ops decision recorded by the onboarding flow.
 */
export type Recommendation = 'CLEAR' | 'REVIEW' | 'REJECT';
export interface KycStartInput extends Idem { subjectRef: string; givenName: string; familyName: string }
export interface KycPort extends ProviderPort {
  startCheck(i: KycStartInput): Promise<{ checkRef: string; applicantRef: string; status: 'IN_PROGRESS' }>;
  checkResult(i: { checkRef: string }): Promise<{ status: 'IN_PROGRESS' | 'COMPLETE'; recommendation?: Recommendation; decisionRequired: true }>;
}
export type LicenceResult = 'ACTIVE' | 'NOT_FOUND' | 'SUSPENDED' | 'EXPIRED' | 'NAME_MISMATCH';
export interface LicenceInput extends Idem { registry: 'EMS' | 'EDA' | 'MOH'; licenceNumber: string; fullName?: string }
export interface LicencePort extends ProviderPort { verifyLicence(i: LicenceInput): Promise<{ result: LicenceResult; ref?: string; validUntil?: string; recommendation: Recommendation; decisionRequired: true }> }

const rec = (r: LicenceResult): Recommendation => (r === 'ACTIVE' ? 'CLEAR' : r === 'NOT_FOUND' || r === 'SUSPENDED' ? 'REJECT' : 'REVIEW');

const kycFixture: AdapterDef<KycPort> = {
  meta: adapterMeta('kyc_identity', 'fixture', 'Deterministic KYC fixture', 'fixture', 'Family name containing #decline => REJECT, #review => REVIEW, otherwise CLEAR; transport scenarios #timeout #flaky #down #malformed'),
  build: () => { const gate = new ScenarioGate(); return {
    async startCheck(i) { gate.enter(scenarioOf(i.familyName), i.idempotencyKey); return { checkRef: `fx_chk_${i.idempotencyKey.slice(0, 8)}${/#decline/.test(i.familyName) ? '_rej' : /#review/.test(i.familyName) ? '_rev' : ''}`, applicantRef: `fx_app_${i.subjectRef.slice(0, 8)}`, status: 'IN_PROGRESS' }; },
    async checkResult(i) { return { status: 'COMPLETE', recommendation: i.checkRef.endsWith('_rej') ? 'REJECT' : i.checkRef.endsWith('_rev') ? 'REVIEW' : 'CLEAR', decisionRequired: true }; },
    health: async () => ({ ok: true }),
  }; },
};

const onfido: AdapterDef<KycPort> = {
  meta: adapterMeta('kyc_identity', 'onfido', 'Onfido-style identity verification', 'vendor', 'POST /v3.6/applicants, POST /v3.6/checks (applicant_id, report_names), GET /v3.6/checks/{id}; Authorization: Token token=...; webhook X-SHA2-Signature = hex HMAC-SHA256 of the raw body'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ authorization: `Token token=${c.values.apiToken}` }) });
    const p: KycPort & WebhookCapable = {
      async startCheck(i) {
        const a = await call({ method: 'POST', path: '/v3.6/applicants', json: { first_name: i.givenName, last_name: i.familyName }, idempotencyKey: `${i.idempotencyKey}:applicant` });
        if (typeof a.json?.id !== 'string') throw new ProviderCallError('BAD_RESPONSE');
        const ch = await call({ method: 'POST', path: '/v3.6/checks', json: { applicant_id: a.json.id, report_names: ['document', 'facial_similarity_photo'] }, idempotencyKey: i.idempotencyKey });
        if (typeof ch.json?.id !== 'string') throw new ProviderCallError('BAD_RESPONSE'); return { checkRef: ch.json.id, applicantRef: a.json.id, status: 'IN_PROGRESS' };
      },
      async checkResult(i) {
        const r = (await call({ path: `/v3.6/checks/${encodeURIComponent(i.checkRef)}` })).json;
        if (r?.status !== 'complete') return { status: 'IN_PROGRESS', decisionRequired: true };
        return { status: 'COMPLETE', recommendation: r.result === 'clear' ? 'CLEAR' : r.result === 'consider' ? 'REVIEW' : 'REJECT', decisionRequired: true };
      },
      async health() { try { await call({ path: '/v3.6/webhooks' }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
      parseWebhook(raw, headers): InboundEvent {
        assertSignedWebhook({ scheme: 'hmac-sha256-hex', secret: c.values.webhookToken, rawBody: raw, headers, signatureHeader: 'x-sha2-signature' });
        let j: any; try { j = JSON.parse(raw); } catch { throw new ProviderCallError('BAD_RESPONSE'); }
        const o = j?.payload?.object; if (typeof o?.id !== 'string') throw new ProviderCallError('BAD_RESPONSE');
        return { eventId: `${o.id}:${j.payload.action}:${o.completed_at_iso8601 ?? ''}`, type: String(j.payload.action ?? 'unknown').slice(0, 60), ref: o.id };
      },
    }; return p;
  },
};

const licFixture: AdapterDef<LicencePort> = {
  meta: adapterMeta('kyc_licence', 'fixture', 'Deterministic licence registry fixture', 'fixture', 'Licence numbers ending 0 = NOT_FOUND, 1 = SUSPENDED, 2 = EXPIRED, name containing #decline = NAME_MISMATCH, others ACTIVE; transport scenarios'),
  build: () => { const gate = new ScenarioGate(); return {
    async verifyLicence(i) {
      gate.enter(scenarioOf(i.fullName, i.licenceNumber), i.idempotencyKey);
      const last = i.licenceNumber.slice(-1); const result: LicenceResult = /#decline/.test(i.fullName ?? '') ? 'NAME_MISMATCH' : last === '0' ? 'NOT_FOUND' : last === '1' ? 'SUSPENDED' : last === '2' ? 'EXPIRED' : 'ACTIVE';
      return { result, ref: `fx_lic_${i.idempotencyKey.slice(0, 8)}`, ...(result === 'ACTIVE' ? { validUntil: '2030-12-31' } : {}), recommendation: rec(result), decisionRequired: true };
    }, health: async () => ({ ok: true }),
  }; },
};
const registry: AdapterDef<LicencePort> = {
  meta: adapterMeta('kyc_licence', 'licence_registry', 'Professional licence registry (neutral contract)', 'vendor', "Kiorex's neutral contract: POST /v1/licences/verify {registry, licenceNumber, fullName?} with x-api-key -> {id, status, validUntil, nameMatch}. No public registry API is documented; the real mapping is pending an agreement"),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ 'x-api-key': c.values.apiKey }) });
    return {
      async verifyLicence(i) {
        if (!/^[A-Za-z0-9/-]{3,30}$/.test(i.licenceNumber)) throw new ProviderCallError('INVALID_REQUEST');
        const r = (await call({ method: 'POST', path: '/v1/licences/verify', json: { registry: i.registry, licenceNumber: i.licenceNumber, fullName: i.fullName }, idempotencyKey: i.idempotencyKey })).json;
        const st = String(r?.status ?? ''); if (!['ACTIVE', 'NOT_FOUND', 'SUSPENDED', 'EXPIRED'].includes(st)) throw new ProviderCallError('BAD_RESPONSE');
        const result: LicenceResult = st === 'ACTIVE' && r.nameMatch === false ? 'NAME_MISMATCH' : (st as LicenceResult);
        return { result, ref: typeof r.id === 'string' ? r.id.slice(0, 64) : undefined, ...(typeof r.validUntil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.validUntil) ? { validUntil: r.validUntil } : {}), recommendation: rec(result), decisionRequired: true };
      },
      async health() { try { await call({ path: '/v1/health' }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

export const kycIdentityFamily: FamilyDef<KycPort> = { family: 'kyc_identity', channel: 'kyc_identity', label: 'KYC identity check', fixture: kycFixture, vendors: { onfido }, readOnly: ['checkResult', 'health'], webhookAdapters: ['onfido'], probe: (p) => p.startCheck({ idempotencyKey: `probe-${Date.now()}`, subjectRef: 'probe', givenName: 'Test', familyName: 'Probe' }) };
export const kycLicenceFamily: FamilyDef<LicencePort> = { family: 'kyc_licence', channel: 'kyc_licence', label: 'Provider licence verification', fixture: licFixture, vendors: { licence_registry: registry }, readOnly: ['health'], probe: (p) => p.verifyLicence({ idempotencyKey: `probe-${Date.now()}`, registry: 'EMS', licenceNumber: 'TEST-12345' }) };
