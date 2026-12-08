import { coverageDisplay, memberNumberParts } from './member-number';

describe('insurance member-number privacy', () => {
  it('stores last4 and hash only', () => {
    const a = memberNumberParts('1234567890');
    expect(a.last4).toBe('7890');
    expect(a.hash).toHaveLength(64);
    expect(JSON.stringify(a)).not.toContain('1234567890');
  });

  it('simulated never displays as approved', () => {
    expect(coverageDisplay('SIMULATED').displayAsApproved).toBe(false);
    expect(coverageDisplay('EXTERNALLY_VERIFIED').displayAsApproved).toBe(true);
    expect(coverageDisplay('PATIENT_DECLARED').displayAsApproved).toBe(false);
  });
});
