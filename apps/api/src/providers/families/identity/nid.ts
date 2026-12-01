import { createHmac } from 'node:crypto';
import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';
import { assertSignedWebhook, type InboundEvent } from '../../core/webhook';
import type { WebhookCapable } from '../../core/webhook-port';

/**
 * National ID verification port (Egypt: 14 digits). The structural check runs HERE, before any vendor call, so malformed numbers never leave Kiorex. The number travels only in the request body
 * to the configured partner; it is never written to audit, logs or idempotency keys. A MATCH means "the partner confirmed the number and details", never legal identity proof by itself.
 */
export type NidResult = 'MATCH' | 'NO_MATCH' | 'NOT_FOUND' | 'INVALID_FORMAT';
export interface NidInput extends Idem { nationalId: string; fullNameAr?: string; dateOfBirth?: string }
export interface NidOutcome { result: NidResult; ref?: string }
export interface NidPort extends ProviderPort { verifyNid(i: NidInput): Promise<NidOutcome> }

const GOV = new Set(['01', '02', '03', '04', '11', '12', '13', '14', '15', '16', '17', '18', '19', '21', '22', '23', '24', '25', '26', '27', '28', '29', '31', '32', '33', '34', '35', '88']);
/** Offline structure of an Egyptian national ID: century digit (2 = 1900s, 3 = 2000s), YYMMDD, governorate code, 3 sequence digits, gender digit (odd = male), check digit. The check digit algorithm is not public, so it is NOT verified here. */
export function parseEgyptianNid(id: string): { valid: boolean; birthDate?: string; governorateCode?: string; gender?: 'M' | 'F' } {
  if (!/^[23]\d{13}$/.test(id)) return { valid: false };
  const year = (id[0] === '2' ? 1900 : 2000) + Number(id.slice(1, 3)); const m = Number(id.slice(3, 5)); const d = Number(id.slice(5, 7)); const gov = id.slice(7, 9);
  const dt = new Date(Date.UTC(year, m - 1, d)); if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || dt.getTime() > Date.now() || !GOV.has(gov)) return { valid: false };
  return { valid: true, birthDate: dt.toISOString().slice(0, 10), governorateCode: gov, gender: Number(id[12]) % 2 ? 'M' : 'F' };
}

const fixture: AdapterDef<NidPort> = {
  meta: adapterMeta('identity_nid', 'fixture', 'Deterministic NID fixture', 'fixture', 'Structural check only; name ending #decline = NO_MATCH, last digit 0 = NOT_FOUND; #timeout #flaky #down #malformed'),
  build: () => { const gate = new ScenarioGate(); return {
    async verifyNid(i) {
      if (!parseEgyptianNid(i.nationalId).valid) return { result: 'INVALID_FORMAT' };
      const sc = scenarioOf(i.fullNameAr); gate.enter(sc, i.idempotencyKey);
      if (sc === 'decline') return { result: 'NO_MATCH' }; if (i.nationalId.endsWith('0')) return { result: 'NOT_FOUND' };
      return { result: 'MATCH', ref: `fixture-${i.idempotencyKey.slice(0, 8)}` };
    }, health: async () => ({ ok: true }),
  }; },
};

const partner: AdapterDef<NidPort> = {
  meta: adapterMeta('identity_nid', 'nid_partner', 'National-ID verification partner (neutral contract)', 'vendor', "Kiorex's neutral partner contract: POST /v1/verifications {nationalId, fullName?, dateOfBirth?} with x-api-key and an HMAC-SHA256 body signature; reply {id, status: MATCH|NO_MATCH|NOT_FOUND}. No public Egyptian NID API exists, so the real partner mapping is pending a contract"),
  build: (c) => {
    const sign = (body: string) => createHmac('sha256', c.values.signingSecret).update(body).digest('hex');
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ 'x-api-key': c.values.apiKey }) });
    const p: NidPort & WebhookCapable = {
      async verifyNid(i) {
        if (!parseEgyptianNid(i.nationalId).valid) return { result: 'INVALID_FORMAT' };
        const body = JSON.stringify({ nationalId: i.nationalId, fullName: i.fullNameAr, dateOfBirth: i.dateOfBirth });
        const r = await call({ method: 'POST', path: '/v1/verifications', rawBody: body, contentType: 'application/json', headers: { 'x-signature': sign(body) }, idempotencyKey: i.idempotencyKey });
        const st = String(r.json?.status ?? ''); if (!['MATCH', 'NO_MATCH', 'NOT_FOUND'].includes(st)) throw new ProviderCallError('BAD_RESPONSE', false, r.status);
        return { result: st as NidResult, ref: typeof r.json.id === 'string' ? r.json.id.slice(0, 64) : undefined };
      },
      async health() { try { await call({ path: '/v1/health' }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
      parseWebhook(raw, headers): InboundEvent {
        assertSignedWebhook({ scheme: 'hmac-sha256-prefixed', secret: c.values.signingSecret, rawBody: raw, headers, signatureHeader: 'x-webhook-signature', timestampHeader: 'x-webhook-timestamp', signedPrefixFromTimestamp: true });
        let j: any; try { j = JSON.parse(raw); } catch { throw new ProviderCallError('BAD_RESPONSE'); }
        if (typeof j?.eventId !== 'string') throw new ProviderCallError('BAD_RESPONSE');
        return { eventId: j.eventId, type: String(j.type ?? 'verification.completed').slice(0, 60), ref: typeof j.id === 'string' ? j.id : undefined, tenantId: typeof j.tenantId === 'string' ? j.tenantId : undefined };
      },
    }; return p;
  },
};

export const identityNidFamily: FamilyDef<NidPort> = {
  family: 'identity_nid', channel: 'identity_nid', label: 'National ID verification', fixture, vendors: { nid_partner: partner }, readOnly: ['health'], webhookAdapters: ['nid_partner'],
  probe: (p) => p.verifyNid({ idempotencyKey: `probe-${Date.now()}`, nationalId: '29001010101011' }),
};
