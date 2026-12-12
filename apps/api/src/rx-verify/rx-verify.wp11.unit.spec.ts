// WP11 (spec section 49), scenario 34: the patient uses a pharmacy outside the Kiorly network. Synthetic facts only.
import { computeVerdicts, overallOf, professionalGate, publicResult, type VerifyFacts } from './rx-verify.core';

const green: VerifyFacts = { authentic: true, lifecycle: 'ACTIVE', integrityVerified: true, certificateValidAtSigning: true, timestampVerified: true, entitlement: { state: 'AVAILABLE', remainingQuantity: 2 }, policy: { allowed: true, code: 'ALLOWED' } };

describe('scenario 34: a pharmacy outside the Kiorly network', () => {
  it('scenario 34: it only ever gets the public level, and that level says it is not a dispensing decision and carries no patient, medicine, clinic or doctor data', () => {
    const r = publicResult(green);
    expect(r.level).toBe('PUBLIC');
    expect(r.notice).toBe('NO_DISPENSING_DECISION_HERE');
    const s = JSON.stringify(r);
    for (const k of ['clinicId', 'signedAt', 'patient', 'items', 'prescriber']) expect(s).not.toContain(k);
    expect(s).not.toMatch(/"remainingQuantity":\d/);
  });
  it('scenario 34: without a Kiorly professional role, or without the patient sharing consent, the professional level is refused', () => {
    expect(professionalGate(['patient'], true)).toEqual({ ok: false, code: 'PROFESSIONAL_ROLE_REQUIRED' });
    expect(professionalGate([], true)).toEqual({ ok: false, code: 'PROFESSIONAL_ROLE_REQUIRED' });
    expect(professionalGate(['pharmacist'], false)).toEqual({ ok: false, code: 'CONSENT_REQUIRED' });
    expect(professionalGate(['pharmacist'], true)).toEqual({ ok: true });
  });
  it('scenario 34: Kiorly cannot see what an outside pharmacy dispensed, so with no entitlement answer the result is never GREEN (no claim of duplicate prevention)', () => {
    const v = computeVerdicts({ ...green, entitlement: undefined });
    expect(v.dispensingEligibility).toBe('UNKNOWN');
    expect(v.remainingQuantity).toBe('UNKNOWN');
    expect(overallOf(v)).toBe('UNKNOWN');
    expect(publicResult({ ...green, entitlement: undefined }).notice).toBe('DO_NOT_DISPENSE_ON_THIS_SCREEN');
  });
});
