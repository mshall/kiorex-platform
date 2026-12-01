import { createHmac } from 'node:crypto';
import { kycIdentityFamily as kyc, kycLicenceFamily as lic } from './kyc';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

describe('KYC and licence verification (FIXTURE_TESTED; recommendations only)', () => {
  const v = { baseUrl: 'https://api.kyc.example.test', apiToken: 'FAKE-TOKEN', webhookToken: 'fake-webhook-token' };
  it('onfido: applicant then check, per-step idempotency keys, token header, result mapping, never an approval', async () => {
    const { adapter, ft } = build(kyc.vendors.onfido, v, [{ url: '/v3.6/applicants', reply: { status: 201, json: { id: 'app-1' } } }, { url: '/v3.6/checks/chk-1', reply: { json: { status: 'complete', result: 'consider' } } }, { method: 'POST', url: '/v3.6/checks', reply: { status: 201, json: { id: 'chk-1', status: 'in_progress' } } }]);
    expect(await adapter.startCheck({ idempotencyKey: 'k', subjectRef: 'prov-1', givenName: 'Test', familyName: 'Doctor' })).toEqual({ checkRef: 'chk-1', applicantRef: 'app-1', status: 'IN_PROGRESS' });
    expect(ft.calls[0].headers.authorization).toBe('Token token=FAKE-TOKEN'); expect(ft.calls[0].headers['idempotency-key']).toBe('k:applicant'); expect(JSON.parse(ft.calls[1].body!)).toMatchObject({ applicant_id: 'app-1', report_names: ['document', 'facial_similarity_photo'] });
    expect(await adapter.checkResult({ checkRef: 'chk-1' })).toEqual({ status: 'COMPLETE', recommendation: 'REVIEW', decisionRequired: true });
    expect((await build(kyc.vendors.onfido, v, [{ url: '/v3.6/checks/x', reply: { json: { status: 'in_progress' } } }]).adapter.checkResult({ checkRef: 'x' })).recommendation).toBeUndefined();
    await expect(build(kyc.vendors.onfido, v, [{ url: '/v3.6/applicants', reply: { status: 422, json: {} } }]).adapter.startCheck({ idempotencyKey: 'k', subjectRef: 's', givenName: 'a', familyName: 'b' })).rejects.toMatchObject({ code: 'INVALID_REQUEST', retryable: false });
  });
  it('onfido webhook: hex HMAC of the raw body', () => {
    const w = build(kyc.vendors.onfido, v, []).adapter as any; const body = JSON.stringify({ payload: { resource_type: 'check', action: 'check.completed', object: { id: 'chk-1', completed_at_iso8601: '2026-12-01T10:00:00Z' } } });
    const sig = createHmac('sha256', 'fake-webhook-token').update(body).digest('hex');
    expect(w.parseWebhook(body, { 'x-sha2-signature': sig })).toMatchObject({ eventId: 'chk-1:check.completed:2026-12-01T10:00:00Z', ref: 'chk-1' });
    expect(() => w.parseWebhook(body, { 'x-sha2-signature': sig.replace(/.$/, '0') })).toThrow('BAD_SIGNATURE');
  });
  it('licence registry: status and name mismatch map to recommendations; malformed numbers never leave; unknown status is BAD_RESPONSE', async () => {
    const mk = (json: unknown) => build(lic.vendors.licence_registry, { baseUrl: 'https://registry.example.test', apiKey: 'FAKE' }, [{ url: '/v1/licences/verify', reply: { json } }]);
    const i = { idempotencyKey: 'k', registry: 'EMS' as const, licenceNumber: 'EMS-12345', fullName: 'Test Doctor' };
    expect(await mk({ id: 'r1', status: 'ACTIVE', nameMatch: true, validUntil: '2029-01-01' }).adapter.verifyLicence(i)).toMatchObject({ result: 'ACTIVE', recommendation: 'CLEAR', validUntil: '2029-01-01', decisionRequired: true });
    expect(await mk({ status: 'ACTIVE', nameMatch: false }).adapter.verifyLicence(i)).toMatchObject({ result: 'NAME_MISMATCH', recommendation: 'REVIEW' });
    expect((await mk({ status: 'SUSPENDED' }).adapter.verifyLicence(i)).recommendation).toBe('REJECT'); expect((await mk({ status: 'EXPIRED' }).adapter.verifyLicence(i)).recommendation).toBe('REVIEW');
    await expect(mk({ status: 'WHO KNOWS' }).adapter.verifyLicence(i)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    const bad = mk({}); await expect(bad.adapter.verifyLicence({ ...i, licenceNumber: '../../x' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' }); expect(bad.ft.calls).toHaveLength(0);
  });
  it('fixtures: deterministic outcomes, SIMULATED, scenarios', async () => {
    const rt = fakeRuntime(); const a = lic.fixture.build({} as never); const i = { idempotencyKey: 'k', registry: 'EMS' as const, licenceNumber: 'EMS-12343' };
    expect(await run(rt, lic, lic.fixture, a, 'simulated', T1, 'verifyLicence', i, () => a.verifyLicence(i))).toMatchObject({ provenance: 'SIMULATED', value: { result: 'ACTIVE', decisionRequired: true } });
    for (const [n, r] of [['0', 'NOT_FOUND'], ['1', 'SUSPENDED'], ['2', 'EXPIRED']]) expect((await a.verifyLicence({ ...i, licenceNumber: `EMS-1234${n}` })).result).toBe(r);
    expect((await a.verifyLicence({ ...i, fullName: 'x#decline' })).result).toBe('NAME_MISMATCH'); await expect(a.verifyLicence({ ...i, licenceNumber: 'EMS-1#timeout' })).rejects.toMatchObject({ code: 'TIMEOUT' });
    const k = kyc.fixture.build({} as never); const s = await k.startCheck({ idempotencyKey: 'k', subjectRef: 'p', givenName: 'a', familyName: 'b#decline' }); expect((await k.checkResult(s)).recommendation).toBe('REJECT');
  });
});
