import { decimalToMinor, insuranceFamily as fam, minorToDecimal } from './insurance';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

const v = { baseUrl: 'https://fhir.payer.example.test/r4', tokenUrl: 'https://auth.payer.example.test/token', clientId: 'kiorex-test', clientSecret: 'FAKE-SECRET' };
const TOKEN = { url: 'auth.payer.example.test/token', reply: { json: { access_token: 'fake-at', expires_in: 600 } } };
const claim = { idempotencyKey: 'k', payerRef: 'PAYER-1', memberId: 'M-100', claimRef: 'CLM-1', currency: 'EGP' as const, serviceDate: '2026-12-01', items: [{ code: 'CONS-01', amountMinor: 25_050 }, { code: 'LAB-02', amountMinor: 10_000 }] };

describe('insurance family (FIXTURE_TESTED)', () => {
  it('money conversion is integer only', () => { expect(minorToDecimal(25_050)).toBe('250.50'); expect(minorToDecimal(5)).toBe('0.05'); expect(decimalToMinor('250.5')).toBe(25_050); expect(decimalToMinor('0.07')).toBe(7); expect(decimalToMinor('1e3')).toBeUndefined(); expect(() => minorToDecimal(1.5)).toThrow(); });
  it('fhir: token once, eligibility request shape, inforce mapping', async () => {
    const mk = (resp: object) => build(fam.vendors.fhir_r4, v, [TOKEN, { url: '/CoverageEligibilityRequest', reply: { json: resp } }]);
    const m = mk({ resourceType: 'CoverageEligibilityResponse', id: 'ce-1', insurance: [{ inforce: true }] });
    expect(await m.adapter.checkEligibility({ idempotencyKey: 'k', payerRef: 'PAYER-1', memberId: 'M-100', serviceDate: '2026-12-01' })).toEqual({ eligible: 'YES', ref: 'ce-1' });
    expect(m.ft.calls[0].body).toContain('grant_type=client_credentials'); expect(m.ft.calls[1].headers.authorization).toBe('Bearer fake-at'); expect(m.ft.calls[1].headers['content-type']).toBe('application/fhir+json'); expect(JSON.parse(m.ft.calls[1].body!)).toMatchObject({ resourceType: 'CoverageEligibilityRequest', purpose: ['validation'] });
    await m.adapter.checkEligibility({ idempotencyKey: 'k2', payerRef: 'P', memberId: 'M', serviceDate: '2026-12-01' }); expect(m.ft.calls.filter((c) => c.url.includes('/token'))).toHaveLength(1);
    expect((await mk({ resourceType: 'CoverageEligibilityResponse', insurance: [{ inforce: false }] }).adapter.checkEligibility({ idempotencyKey: 'k', payerRef: 'P', memberId: 'M', serviceDate: '2026-12-01' })).eligible).toBe('NO');
    expect((await mk({ resourceType: 'CoverageEligibilityResponse', insurance: [{}] }).adapter.checkEligibility({ idempotencyKey: 'k', payerRef: 'P', memberId: 'M', serviceDate: '2026-12-01' })).eligible).toBe('UNKNOWN');
    await expect(mk({ resourceType: 'OperationOutcome' }).adapter.checkEligibility({ idempotencyKey: 'k', payerRef: 'P', memberId: 'M', serviceDate: '2026-12-01' })).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });
  it('fhir claims: decimal amounts from minor units, partial, denied (zero benefit), queued, error, missing id', async () => {
    const resp = (o: string, benefit?: string) => ({ resourceType: 'ClaimResponse', id: 'cr-1', outcome: o, total: benefit ? [{ category: { coding: [{ code: 'benefit' }] }, amount: { value: benefit, currency: 'EGP' } }] : [] });
    const mk = (r: object) => build(fam.vendors.fhir_r4, v, [TOKEN, { method: 'POST', url: '/Claim', reply: { status: 201, json: r } }]);
    const a = mk(resp('complete', '350.50')); expect(await a.adapter.submitClaim(claim)).toEqual({ payerClaimRef: 'cr-1', status: 'APPROVED', approvedMinor: 35_050 });
    const sent = JSON.parse(a.ft.calls[1].body!); expect(sent.total).toEqual({ value: '350.50', currency: 'EGP' }); expect(sent.item[0].net.value).toBe('250.50'); expect(a.ft.calls[1].headers['idempotency-key']).toBe('k');
    expect(await mk(resp('partial', '100.00')).adapter.submitClaim(claim)).toMatchObject({ status: 'PARTIAL', approvedMinor: 10_000 }); expect((await mk(resp('complete', '0.00')).adapter.submitClaim(claim)).status).toBe('DENIED');
    expect(await mk(resp('queued')).adapter.submitClaim(claim)).toEqual({ payerClaimRef: 'cr-1', status: 'QUEUED' }); expect((await mk(resp('error')).adapter.submitClaim(claim)).status).toBe('ERROR');
    await expect(mk({ resourceType: 'ClaimResponse', outcome: 'complete' }).adapter.submitClaim(claim)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(mk(resp('weird')).adapter.submitClaim(claim)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(a.adapter.submitClaim({ ...claim, items: [] })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    await expect(a.adapter.submitClaim({ ...claim, items: [{ code: 'X', amountMinor: 1.5 }] })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });
  it('fhir: token failure is UNAUTHORIZED; 429 retryable; status poll; health reads the capability statement', async () => {
    await expect(build(fam.vendors.fhir_r4, v, [{ url: '/token', reply: { status: 401, json: {} } }]).adapter.claimStatus({ payerClaimRef: 'x' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(build(fam.vendors.fhir_r4, v, [TOKEN, { url: '/Claim', reply: { status: 429, json: {} } }]).adapter.submitClaim(claim)).rejects.toMatchObject({ code: 'RATE_LIMITED', retryable: true });
    expect(await build(fam.vendors.fhir_r4, v, [TOKEN, { url: '/ClaimResponse/cr-1', reply: { json: { resourceType: 'ClaimResponse', id: 'cr-1', outcome: 'complete', total: [{ category: { coding: [{ code: 'benefit' }] }, amount: { value: '10' } }] } } }]).adapter.claimStatus({ payerClaimRef: 'cr-1' })).toEqual({ status: 'APPROVED', approvedMinor: 1000 });
    expect((await build(fam.vendors.fhir_r4, v, [TOKEN, { url: '/metadata', reply: { json: { resourceType: 'CapabilityStatement' } } }]).adapter.health()).ok).toBe(true);
  });
  it('fixture: eligibility, approve, partial, deny, duplicate key via runtime, SIMULATED', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({} as never);
    expect(await run(rt, fam, fam.fixture, a, 'simulated', T1, 'submitClaim', claim, () => a.submitClaim(claim))).toMatchObject({ provenance: 'SIMULATED', value: { status: 'APPROVED', approvedMinor: 35_050 } });
    await expect(run(rt, fam, fam.fixture, a, 'simulated', T1, 'submitClaim', claim, () => a.submitClaim(claim))).rejects.toMatchObject({ code: 'DUPLICATE_REQUEST' });
    expect((await a.submitClaim({ ...claim, claimRef: 'c#partial' })).approvedMinor).toBe(17_525); expect((await a.submitClaim({ ...claim, claimRef: 'c#decline' })).status).toBe('DENIED'); expect((await a.submitClaim({ ...claim, items: [{ code: 'X', amountMinor: 20_000_000 }] })).status).toBe('DENIED');
    const e = (memberId: string) => a.checkEligibility({ idempotencyKey: 'e', payerRef: 'P', memberId, serviceDate: '2026-12-01' }); expect((await e('M10')).eligible).toBe('NO'); expect((await e('M19')).eligible).toBe('UNKNOWN'); expect((await e('M11')).eligible).toBe('YES');
    await expect(e('M1#timeout')).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});
