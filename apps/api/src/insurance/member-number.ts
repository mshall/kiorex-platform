import { createHash } from 'node:crypto';

/** Privacy-preserving member number: last4 for display + salted hash for duplicate detection. Full number never persisted. */
export function memberNumberParts(raw: string, pepper = 'kiorex-insurance-v1'): { last4: string | null; hash: string | null } {
  const digits = String(raw ?? '').replace(/\s+/g, '').trim();
  if (!digits) return { last4: null, hash: null };
  const last4 = digits.length <= 4 ? digits : digits.slice(-4);
  const hash = createHash('sha256').update(`${pepper}:${digits}`).digest('hex');
  return { last4, hash };
}

export function coverageDisplay(verificationStatus: string): { displayAsApproved: boolean; label: string } {
  if (verificationStatus === 'SIMULATED') return { displayAsApproved: false, label: 'SIMULATED_NOT_LIVE' };
  if (verificationStatus === 'EXTERNALLY_VERIFIED' || verificationStatus === 'MANUALLY_VERIFIED') {
    return { displayAsApproved: true, label: 'VERIFIED' };
  }
  return { displayAsApproved: false, label: 'UNVERIFIED' };
}
