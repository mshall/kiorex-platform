import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';
import { assertSignedWebhook, type InboundEvent } from '../../core/webhook';
import type { WebhookCapable } from '../../core/webhook-port';

/**
 * E-signature and document-signing port (E16 support). THIS LAYER NEVER CLAIMS LEGAL VALIDITY: every result carries `legalValidity: 'NOT_ASSESSED'`. Whether a signature type is acceptable for a
 * document class (prescriptions, consent forms, contracts) is a counsel and provider decision recorded outside the code. Documents are referenced by SHA-256; bytes go to the vendor only where its API needs them.
 */
export type EnvelopeStatus = 'SENT' | 'COMPLETED' | 'DECLINED' | 'VOIDED' | 'EXPIRED';
export interface Signer { signerRef: string; name: string; email: string }
export interface EnvelopeInput extends Idem { documentName: string; documentSha256: string; documentBase64: string; signers: Signer[]; subject?: string }
export interface Legal { legalValidity: 'NOT_ASSESSED' }
export interface ESignPort extends ProviderPort {
  createEnvelope(i: EnvelopeInput): Promise<{ envelopeRef: string; status: EnvelopeStatus } & Legal>;
  envelopeStatus(i: { envelopeRef: string }): Promise<{ status: EnvelopeStatus } & Legal>;
  /** Remote signing of a document hash by a trust service (CSC API); returns the raw signature value, not a validated signed document. */
  signHash(i: Idem & { hashBase64: string }): Promise<{ signatureBase64: string; signatureLevel: 'UNASSESSED' } & Legal>;
}
const L: Legal = { legalValidity: 'NOT_ASSESSED' };
const unsupported = (): never => { throw new ProviderCallError('INVALID_REQUEST'); };
const STATUS: Record<string, EnvelopeStatus> = { sent: 'SENT', delivered: 'SENT', created: 'SENT', completed: 'COMPLETED', declined: 'DECLINED', voided: 'VOIDED', expired: 'EXPIRED' };

const fixture: AdapterDef<ESignPort> = {
  meta: adapterMeta('esign', 'fixture', 'Deterministic e-signature fixture', 'fixture', 'Envelope ids derive from the idempotency key; documentName #decline => DECLINED on status; #timeout #flaky #down #malformed scenarios'),
  build: () => { const gate = new ScenarioGate(); return {
    async createEnvelope(i) { gate.enter(scenarioOf(i.documentName), i.idempotencyKey); if (!i.signers.length) throw new ProviderCallError('INVALID_REQUEST'); return { envelopeRef: `fx_env_${i.idempotencyKey.slice(0, 10)}`, status: 'SENT', ...L }; },
    async envelopeStatus(i) { return { status: i.envelopeRef.includes('#decline') ? 'DECLINED' : 'COMPLETED', ...L }; },
    async signHash(i) { gate.enter(scenarioOf(i.idempotencyKey), i.idempotencyKey); return { signatureBase64: Buffer.from(`fixture-signature:${i.hashBase64}`).toString('base64'), signatureLevel: 'UNASSESSED', ...L }; },
    health: async () => ({ ok: true }),
  }; },
};

const docusign: AdapterDef<ESignPort> = {
  meta: adapterMeta('esign', 'docusign', 'DocuSign eSignature REST API v2.1', 'vendor', 'POST /restapi/v2.1/accounts/{id}/envelopes (documents, recipients.signers, status sent); GET envelope status; Connect webhook X-DocuSign-Signature-1 = base64 HMAC-SHA256 of the raw body'),
  build: (c) => {
    const acct = `/restapi/v2.1/accounts/${c.values.accountId}`; const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ authorization: `Bearer ${c.values.accessToken}` }) });
    const p: ESignPort & WebhookCapable = {
      async createEnvelope(i) {
        const body = { emailSubject: i.subject ?? 'Document for signature', status: 'sent', documents: [{ documentBase64: i.documentBase64, name: i.documentName, fileExtension: 'pdf', documentId: '1' }], recipients: { signers: i.signers.map((s, n) => ({ email: s.email, name: s.name, recipientId: String(n + 1), routingOrder: String(n + 1), clientUserId: undefined, customFields: [`ref:${s.signerRef}`] })) } };
        const r = await call({ method: 'POST', path: `${acct}/envelopes`, json: body, idempotencyKey: i.idempotencyKey });
        if (typeof r.json?.envelopeId !== 'string') throw new ProviderCallError('BAD_RESPONSE', false, r.status); return { envelopeRef: r.json.envelopeId, status: STATUS[String(r.json.status).toLowerCase()] ?? 'SENT', ...L };
      },
      async envelopeStatus(i) { const r = await call({ path: `${acct}/envelopes/${encodeURIComponent(i.envelopeRef)}` }); const st = STATUS[String(r.json?.status ?? '').toLowerCase()]; if (!st) throw new ProviderCallError('BAD_RESPONSE'); return { status: st, ...L }; },
      signHash: async () => unsupported(),
      async health() { try { await call({ path: acct }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
      parseWebhook(raw, headers): InboundEvent {
        assertSignedWebhook({ scheme: 'hmac-sha256-base64', secret: c.values.connectHmacKey, rawBody: raw, headers, signatureHeader: 'x-docusign-signature-1' });
        let j: any; try { j = JSON.parse(raw); } catch { throw new ProviderCallError('BAD_RESPONSE'); }
        const id = j?.data?.envelopeId; if (typeof id !== 'string') throw new ProviderCallError('BAD_RESPONSE');
        return { eventId: `${id}:${j.event}:${j.generatedDateTime ?? ''}`, type: String(j.event ?? 'unknown').slice(0, 60), ref: id };
      },
    }; return p;
  },
};

const SHA256_OID = '2.16.840.1.101.3.4.2.1'; const RSA_SHA256_OID = '1.2.840.113549.1.1.11';
const csc: AdapterDef<ESignPort> = {
  meta: adapterMeta('esign', 'csc', 'Cloud Signature Consortium API v2', 'vendor', 'POST /credentials/authorize (credentialID, numSignatures, hash) -> SAD; POST /signatures/signHash (credentialID, SAD, hash[], hashAlgo, signAlgo) -> signatures[]; POST /info (CSC API v2.0 specification)'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ authorization: `Bearer ${c.values.accessToken}` }) });
    return {
      createEnvelope: async () => unsupported(), envelopeStatus: async () => unsupported(),
      async signHash(i) {
        if (!/^[A-Za-z0-9+/]{43}=$/.test(i.hashBase64)) throw new ProviderCallError('INVALID_REQUEST'); // base64 of a 32-byte SHA-256
        const a = await call({ method: 'POST', path: '/credentials/authorize', json: { credentialID: c.values.credentialId, numSignatures: 1, hash: [i.hashBase64] }, idempotencyKey: `${i.idempotencyKey}:auth` });
        if (typeof a.json?.SAD !== 'string') throw new ProviderCallError('BAD_RESPONSE');
        const r = await call({ method: 'POST', path: '/signatures/signHash', json: { credentialID: c.values.credentialId, SAD: a.json.SAD, hash: [i.hashBase64], hashAlgo: SHA256_OID, signAlgo: RSA_SHA256_OID }, idempotencyKey: i.idempotencyKey });
        const sig = r.json?.signatures?.[0]; if (typeof sig !== 'string' || !sig) throw new ProviderCallError('BAD_RESPONSE'); return { signatureBase64: sig, signatureLevel: 'UNASSESSED', ...L };
      },
      async health() { try { const r = await call({ method: 'POST', path: '/info', json: {} }); return { ok: typeof r.json?.specs === 'string', code: typeof r.json?.specs === 'string' ? undefined : 'BAD_INFO' }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

export const esignFamily: FamilyDef<ESignPort> = {
  family: 'esign', channel: 'esign', label: 'E-signature and document signing', fixture, vendors: { docusign, csc }, readOnly: ['envelopeStatus', 'health'], webhookAdapters: ['docusign'],
  probe: (p) => p.signHash({ idempotencyKey: `probe-${Date.now()}`, hashBase64: Buffer.alloc(32, 1).toString('base64') }),
};
export { SHA256_OID, RSA_SHA256_OID };
