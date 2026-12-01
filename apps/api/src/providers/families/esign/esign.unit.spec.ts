import { createHmac } from 'node:crypto';
import { esignFamily as fam, RSA_SHA256_OID, SHA256_OID } from './esign';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

const hash = Buffer.alloc(32, 7).toString('base64');
const doc = { idempotencyKey: 'k', documentName: 'consent.pdf', documentSha256: 'a'.repeat(64), documentBase64: 'JVBERg==', signers: [{ signerRef: 's1', name: 'Test Signer', email: 'signer@example.test' }] };
const ds = { baseUrl: 'https://demo.docusign.example.test', accountId: '11111111-2222-3333-4444-555555555555', accessToken: 'fake-token', connectHmacKey: 'fake-connect-key' };

describe('e-signature family (FIXTURE_TESTED; never a legal validity claim)', () => {
  it('docusign: envelope body per the v2.1 shape, status mapping, results say NOT_ASSESSED', async () => {
    const { adapter, ft } = build(fam.vendors.docusign, ds, [{ method: 'POST', url: '/envelopes', reply: { status: 201, json: { envelopeId: 'env-1', status: 'sent' } } }, { method: 'GET', url: '/envelopes/env-1', reply: { json: { status: 'completed' } } }]);
    expect(await adapter.createEnvelope(doc)).toEqual({ envelopeRef: 'env-1', status: 'SENT', legalValidity: 'NOT_ASSESSED' });
    const sent = JSON.parse(ft.calls[0].body!); expect(sent.status).toBe('sent'); expect(sent.recipients.signers[0]).toMatchObject({ email: 'signer@example.test', recipientId: '1' }); expect(ft.calls[0].headers.authorization).toBe('Bearer fake-token'); expect(ft.calls[0].url).toContain('/restapi/v2.1/accounts/11111111');
    expect(await adapter.envelopeStatus({ envelopeRef: 'env-1' })).toEqual({ status: 'COMPLETED', legalValidity: 'NOT_ASSESSED' });
    await expect(adapter.signHash({ idempotencyKey: 'k', hashBase64: hash })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    await expect(build(fam.vendors.docusign, ds, [{ url: '/envelopes', reply: { json: { status: 'sent' } } }]).adapter.createEnvelope(doc)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(build(fam.vendors.docusign, ds, [{ url: '/envelopes', reply: { status: 401, json: {} } }]).adapter.createEnvelope(doc)).rejects.toMatchObject({ code: 'UNAUTHORIZED', retryable: false });
  });
  it('docusign Connect webhook: base64 HMAC of the raw body, tamper refused, event id carries envelope and event', () => {
    const w = build(fam.vendors.docusign, ds, []).adapter as any; const body = JSON.stringify({ event: 'envelope-completed', generatedDateTime: '2026-12-01T10:00:00Z', data: { envelopeId: 'env-1' } });
    const sig = createHmac('sha256', 'fake-connect-key').update(body).digest('base64');
    expect(w.parseWebhook(body, { 'x-docusign-signature-1': sig })).toEqual({ eventId: 'env-1:envelope-completed:2026-12-01T10:00:00Z', type: 'envelope-completed', ref: 'env-1' });
    expect(() => w.parseWebhook(body.replace('env-1', 'env-2'), { 'x-docusign-signature-1': sig })).toThrow('BAD_SIGNATURE'); expect(() => w.parseWebhook(body, {})).toThrow('BAD_SIGNATURE');
  });
  it('csc: authorize then signHash with the SHA-256 and RSA-SHA256 OIDs; bad hash length refused before any call', async () => {
    const { adapter, ft } = build(fam.vendors.csc, { baseUrl: 'https://tsp.example.test/csc/v2', credentialId: 'cred-test-1', accessToken: 'fake' }, [{ url: '/credentials/authorize', reply: { json: { SAD: 'sad-fake' } } }, { url: '/signatures/signHash', reply: { json: { signatures: ['c2lnbmF0dXJl'] } } }]);
    expect(await adapter.signHash({ idempotencyKey: 'k', hashBase64: hash })).toEqual({ signatureBase64: 'c2lnbmF0dXJl', signatureLevel: 'UNASSESSED', legalValidity: 'NOT_ASSESSED' });
    expect(JSON.parse(ft.calls[1].body!)).toMatchObject({ credentialID: 'cred-test-1', SAD: 'sad-fake', hashAlgo: SHA256_OID, signAlgo: RSA_SHA256_OID, hash: [hash] });
    expect(ft.calls[0].headers['idempotency-key']).toBe('k:auth');
    await expect(adapter.signHash({ idempotencyKey: 'k', hashBase64: 'short' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' }); expect(ft.calls).toHaveLength(2);
    await expect(build(fam.vendors.csc, { baseUrl: 'https://t.test', credentialId: 'c', accessToken: 'f' }, [{ url: '/credentials/authorize', reply: { json: {} } }]).adapter.signHash({ idempotencyKey: 'k', hashBase64: hash })).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    expect((await build(fam.vendors.csc, { baseUrl: 'https://t.test', credentialId: 'c', accessToken: 'f' }, [{ url: '/info', reply: { json: { specs: '2.0.0.0', name: 'tsp' } } }]).adapter.health()).ok).toBe(true);
  });
  it('fixture: SIMULATED, idempotent, scenarios', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({} as never);
    const r = await run(rt, fam, fam.fixture, a, 'simulated', T1, 'createEnvelope', doc, () => a.createEnvelope(doc)); expect(r).toMatchObject({ provenance: 'SIMULATED', value: { status: 'SENT', legalValidity: 'NOT_ASSESSED' } });
    await expect(run(rt, fam, fam.fixture, a, 'simulated', T1, 'createEnvelope', doc, () => a.createEnvelope(doc))).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST' });
    await expect(a.createEnvelope({ ...doc, documentName: 'x#timeout' })).rejects.toMatchObject({ code: 'TIMEOUT' }); await expect(a.createEnvelope({ ...doc, signers: [] })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    expect((await a.envelopeStatus({ envelopeRef: 'x#decline' })).status).toBe('DECLINED');
  });
});
