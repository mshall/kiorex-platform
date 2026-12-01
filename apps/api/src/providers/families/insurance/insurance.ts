import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';

/**
 * Insurance eligibility and claims port (E34). Money is integer MINOR units (EGP piastres) end to end; FHIR decimals are converted with integer arithmetic only. A claim answer is the PAYER's answer:
 * `APPROVED` is never inferred, and a claim is never reported as submitted unless the payer returned a reference.
 */
export interface EligibilityInput extends Idem { payerRef: string; memberId: string; serviceDate: string }
export interface ClaimItem { code: string; amountMinor: number }
export interface ClaimInput extends Idem { payerRef: string; memberId: string; claimRef: string; currency: 'EGP'; serviceDate: string; items: ClaimItem[] }
export type ClaimStatus = 'QUEUED' | 'APPROVED' | 'PARTIAL' | 'DENIED' | 'ERROR';
export interface InsurancePort extends ProviderPort {
  checkEligibility(i: EligibilityInput): Promise<{ eligible: 'YES' | 'NO' | 'UNKNOWN'; ref?: string }>;
  submitClaim(i: ClaimInput): Promise<{ payerClaimRef: string; status: ClaimStatus; approvedMinor?: number }>;
  claimStatus(i: { payerClaimRef: string }): Promise<{ status: ClaimStatus; approvedMinor?: number }>;
}
export const minorToDecimal = (m: number) => { if (!Number.isInteger(m) || m < 0) throw new ProviderCallError('INVALID_REQUEST'); return `${Math.floor(m / 100)}.${String(m % 100).padStart(2, '0')}`; };
export const decimalToMinor = (v: unknown): number | undefined => { const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(v ?? '')); return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0) : undefined; };
const STATUS: Record<string, ClaimStatus> = { queued: 'QUEUED', complete: 'APPROVED', partial: 'PARTIAL', error: 'ERROR' };

const fixture: AdapterDef<InsurancePort> = {
  meta: adapterMeta('insurance', 'fixture', 'Deterministic payer fixture', 'fixture', 'Member ids ending 0 = not eligible, 9 = UNKNOWN; claims with a total over 10 000 000 minor are DENIED, a claimRef containing #decline is DENIED, #partial pays half; transport scenarios'),
  build: () => { const gate = new ScenarioGate(); const total = (i: ClaimInput) => i.items.reduce((s, x) => s + x.amountMinor, 0); return {
    async checkEligibility(i) { gate.enter(scenarioOf(i.memberId), i.idempotencyKey); return { eligible: i.memberId.endsWith('0') ? 'NO' : i.memberId.endsWith('9') ? 'UNKNOWN' : 'YES', ref: `fx_elig_${i.idempotencyKey.slice(0, 8)}` }; },
    async submitClaim(i) { gate.enter(scenarioOf(i.claimRef), i.idempotencyKey); const t = total(i); if (!i.items.length) throw new ProviderCallError('INVALID_REQUEST');
      const ref = `fx_clm_${i.idempotencyKey.slice(0, 8)}${/#partial/.test(i.claimRef) ? '_p' : /#decline/.test(i.claimRef) || t > 10_000_000 ? '_d' : ''}`; return ref.endsWith('_d') ? { payerClaimRef: ref, status: 'DENIED' } : ref.endsWith('_p') ? { payerClaimRef: ref, status: 'PARTIAL', approvedMinor: Math.floor(t / 2) } : { payerClaimRef: ref, status: 'APPROVED', approvedMinor: t }; },
    async claimStatus(i) { return i.payerClaimRef.endsWith('_d') ? { status: 'DENIED' } : { status: 'APPROVED' }; },
    health: async () => ({ ok: true }),
  }; },
};

const fhir: AdapterDef<InsurancePort> = {
  meta: adapterMeta('insurance', 'fhir_r4', 'HL7 FHIR R4 payer API', 'vendor', 'OAuth2 client credentials; POST /CoverageEligibilityRequest -> CoverageEligibilityResponse (insurance[].inforce); POST /Claim -> ClaimResponse (outcome queued|complete|partial|error, total[].amount); GET /ClaimResponse/{id} (HL7 FHIR R4 financial module)'),
  build: (c) => {
    let tok: { v: string; exp: number } | undefined;
    const raw = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: async () => ({ authorization: `Bearer ${await token()}`, accept: 'application/fhir+json' }) });
    const auth = vendorHttp({ transport: c.transport, baseUrl: c.values.tokenUrl });
    async function token() {
      if (tok && tok.exp - 60_000 > c.now()) return tok.v;
      const r = await auth({ method: 'POST', path: '', form: { grant_type: 'client_credentials', client_id: c.values.clientId, client_secret: c.values.clientSecret } });
      if (typeof r.json?.access_token !== 'string') throw new ProviderCallError('UNAUTHORIZED'); tok = { v: r.json.access_token, exp: c.now() + (Number(r.json.expires_in) || 300) * 1000 }; return tok.v;
    }
    const fhirJson = (path: string, resource: object, key: string) => raw({ method: 'POST', path, rawBody: JSON.stringify(resource), contentType: 'application/fhir+json', idempotencyKey: key });
    const outcome = (j: any): { status: ClaimStatus; approvedMinor?: number } => {
      if (j?.resourceType !== 'ClaimResponse') throw new ProviderCallError('BAD_RESPONSE');
      const o = String(j.outcome ?? ''); let status = STATUS[o]; if (!status) throw new ProviderCallError('BAD_RESPONSE');
      const paid = decimalToMinor((j.total ?? []).find((t: any) => t?.category?.coding?.[0]?.code === 'benefit')?.amount?.value);
      if (status === 'APPROVED' && paid === 0) status = 'DENIED'; return { status, ...(paid !== undefined && (status === 'APPROVED' || status === 'PARTIAL') ? { approvedMinor: paid } : {}) };
    };
    return {
      async checkEligibility(i) {
        const j = (await fhirJson('/CoverageEligibilityRequest', { resourceType: 'CoverageEligibilityRequest', status: 'active', purpose: ['validation'], servicedDate: i.serviceDate, created: new Date(c.now()).toISOString(), insurer: { identifier: { value: i.payerRef } }, patient: { identifier: { value: i.memberId } }, insurance: [{ focal: true, coverage: { identifier: { value: i.memberId } } }] }, i.idempotencyKey)).json;
        if (j?.resourceType !== 'CoverageEligibilityResponse') throw new ProviderCallError('BAD_RESPONSE');
        const inforce = j.insurance?.[0]?.inforce; return { eligible: inforce === true ? 'YES' : inforce === false ? 'NO' : 'UNKNOWN', ref: typeof j.id === 'string' ? j.id.slice(0, 64) : undefined };
      },
      async submitClaim(i) {
        if (!i.items.length) throw new ProviderCallError('INVALID_REQUEST'); const total = i.items.reduce((s, x) => s + x.amountMinor, 0);
        const j = (await fhirJson('/Claim', { resourceType: 'Claim', status: 'active', type: { coding: [{ code: 'professional' }] }, use: 'claim', created: new Date(c.now()).toISOString(), identifier: [{ value: i.claimRef }], insurer: { identifier: { value: i.payerRef } }, patient: { identifier: { value: i.memberId } }, priority: { coding: [{ code: 'normal' }] }, insurance: [{ sequence: 1, focal: true, coverage: { identifier: { value: i.memberId } } }], item: i.items.map((x, n) => ({ sequence: n + 1, productOrService: { coding: [{ code: x.code }] }, servicedDate: i.serviceDate, net: { value: minorToDecimal(x.amountMinor), currency: i.currency } })), total: { value: minorToDecimal(total), currency: i.currency } }, i.idempotencyKey)).json;
        if (typeof j?.id !== 'string') throw new ProviderCallError('BAD_RESPONSE'); return { payerClaimRef: j.id, ...outcome(j) };
      },
      async claimStatus(i) { return outcome((await raw({ path: `/ClaimResponse/${encodeURIComponent(i.payerClaimRef)}` })).json); },
      async health() { try { const r = await raw({ path: '/metadata' }); return { ok: r.json?.resourceType === 'CapabilityStatement', code: r.json?.resourceType === 'CapabilityStatement' ? undefined : 'BAD_METADATA' }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

export const insuranceFamily: FamilyDef<InsurancePort> = {
  family: 'insurance', channel: 'insurance', label: 'Insurance eligibility and claims', fixture, vendors: { fhir_r4: fhir }, readOnly: ['claimStatus', 'health'],
  probe: (p) => p.checkEligibility({ idempotencyKey: `probe-${Date.now()}`, payerRef: 'PAYER-TEST', memberId: 'MEMBER-TEST-1', serviceDate: '2026-12-01' }),
};
