import { computeVerdicts, isProfessional, lifecycleOf, NOT_FOUND_BODY, overallOf, professionalGate, professionalResult, publicResult, VERDICT_KEYS, VERIFY_HEADERS, type VerifyFacts } from './rx-verify.core';

const green: VerifyFacts = { authentic: true, lifecycle: 'ACTIVE', integrityVerified: true, certificateValidAtSigning: true, timestampVerified: true, entitlement: { state: 'AVAILABLE', remainingQuantity: 2 }, policy: { allowed: true, code: 'ALLOWED' } };

describe('rx-verify verdicts', () => {
  it('all facts established and good => GREEN', () => expect(publicResult(green).overall).toBe('GREEN'));
  it('each of the eight verdicts is independent: UNKNOWN in any one blocks GREEN', () => {
    const unknownFor: Record<string, Partial<VerifyFacts>> = {
      cryptographicIntegrity: { integrityVerified: undefined }, certificateValidityAtSigning: { certificateValidAtSigning: null }, timestampEvidence: { timestampVerified: undefined },
      dispensingEligibility: { entitlement: undefined }, regulatoryEligibility: { policy: null }, remainingQuantity: { entitlement: { state: 'AVAILABLE', remainingQuantity: null } },
    };
    for (const [k, patch] of Object.entries(unknownFor)) { const v = computeVerdicts({ ...green, ...patch }); expect(v[k as keyof typeof v]).toBe('UNKNOWN'); expect(overallOf(v)).toBe('UNKNOWN'); }
    expect(VERDICT_KEYS).toHaveLength(8);
  });
  it('a failed fact is RED and beats UNKNOWN', () => expect(overallOf(computeVerdicts({ ...green, integrityVerified: false, policy: null }))).toBe('RED'));
  it('unknown policy denies (scenario 35): never GREEN', () => { const v = computeVerdicts({ ...green, policy: undefined }); expect(v.regulatoryEligibility).toBe('UNKNOWN'); expect(overallOf(v)).not.toBe('GREEN'); expect(computeVerdicts({ ...green, policy: { allowed: false, code: 'UNKNOWN_POLICY' } }).regulatoryEligibility).toBe('RED'); });
  it.each(['REVOKED', 'CANCELLED', 'SUPERSEDED', 'EXPIRED'] as const)('%s is RED on lifecycle and dispensing (scenarios 13, 14)', (s) => { const v = computeVerdicts({ ...green, lifecycle: s }); expect(v.lifecycleStatus).toBe('RED'); expect(v.dispensingEligibility).toBe('RED'); expect(overallOf(v)).toBe('RED'); });
  it('missing timestamp evidence checked-and-absent is AMBER, not GREEN', () => expect(overallOf(computeVerdicts({ ...green, timestampVerified: false }))).toBe('AMBER'));
  it('exhausted quantity is RED; reserved is AMBER', () => { expect(computeVerdicts({ ...green, entitlement: { state: 'EXHAUSTED', remainingQuantity: 0 } }).remainingQuantity).toBe('RED'); expect(computeVerdicts({ ...green, entitlement: { state: 'RESERVED', remainingQuantity: 1 } }).dispensingEligibility).toBe('AMBER'); });
  it('lifecycleOf: revoke beats everything, unknown rxState fails closed, expiry only when otherwise active', () => {
    expect(lifecycleOf({ status: 'REVOKED', rxState: null }, true)).toBe('REVOKED');
    expect(lifecycleOf({ status: 'ACTIVE', rxState: 'CANCELLED' }, true)).toBe('CANCELLED');
    expect(lifecycleOf({ status: 'ACTIVE', rxState: 'WEIRD' }, false)).toBe('REVOKED');
    expect(lifecycleOf({ status: 'ACTIVE', rxState: null }, true)).toBe('EXPIRED');
    expect(lifecycleOf({ status: 'ACTIVE', rxState: null }, false)).toBe('ACTIVE');
  });
});

describe('rx-verify levels and headers', () => {
  it('public result carries no patient, drug, clinic or doctor data', () => { const s = JSON.stringify(publicResult(green)); for (const k of ['clinicId', 'signedAt', 'patient', 'items', 'prescriber']) expect(s).not.toContain(k); });
  it('professional result adds minimal operational detail only', () => { const r = professionalResult(green, { clinicId: 'c1', signedAt: new Date('2026-01-01T00:00:00Z'), validUntilMs: Date.parse('2026-02-01T00:00:00Z') }); expect(r.clinicId).toBe('c1'); expect(r.remainingQuantity).toBe(2); expect(JSON.stringify(r)).not.toMatch(/patient|items|prescriber/); });
  it('professional gate needs a professional role and consent', () => {
    expect(professionalGate(['patient'], true)).toEqual({ ok: false, code: 'PROFESSIONAL_ROLE_REQUIRED' });
    expect(professionalGate(['pharmacist'], false)).toEqual({ ok: false, code: 'CONSENT_REQUIRED' });
    expect(professionalGate(['pharmacist'], true)).toEqual({ ok: true });
    expect(isProfessional([])).toBe(false);
  });
  it('headers: noindex, no-referrer, no-store; uniform not-found body is frozen', () => {
    expect(VERIFY_HEADERS['X-Robots-Tag']).toMatch(/noindex/); expect(VERIFY_HEADERS['Referrer-Policy']).toBe('no-referrer'); expect(VERIFY_HEADERS['Cache-Control']).toMatch(/no-store/);
    expect(Object.isFrozen(NOT_FOUND_BODY)).toBe(true);
  });
});
