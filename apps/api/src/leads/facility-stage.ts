/**
 * Where a facility stands on its way from first contact to a paying, published customer (Depth Master 07). Pure: no I/O.
 *
 *   INQUIRY   a short demo inquiry or an unprocessed join request: no workspace, nothing verified, nothing published
 *   TRIAL     a workspace exists (trial or onboarding), credentials not yet verified
 *   VERIFIED  every required credential verified by an accountable person; not paying (free standalone or trial still open)
 *   PAID      verified AND an active paid software subscription
 *
 * Two facts never merge: a subscription (software fee) does not verify a facility, and verification does not start a subscription.
 * A facility that pays but is not verified stays TRIAL (`paidUnverified`): it is billed for software, never published.
 */
export const FACILITY_STAGES = ['INQUIRY', 'TRIAL', 'VERIFIED', 'PAID'] as const;
export type FacilityStage = (typeof FACILITY_STAGES)[number];

export interface StageSignals {
  /** The lead intent: DEMO is a short inquiry, JOIN a registration request. */
  intent?: 'DEMO' | 'JOIN';
  /** A workspace (trial or onboarding draft) was created for this facility. */
  hasWorkspace: boolean;
  /** Every required credential is VERIFIED by a person (never inferred from a payment or a form). */
  credentialsVerified: boolean;
  /** An active, paid software subscription (not a trial, not a marketplace acquisition charge). */
  paidSubscriptionActive: boolean;
  /** The facility has been suspended or its verification has lapsed or been revoked. */
  suspended?: boolean;
}

export function facilityStage(s: StageSignals): FacilityStage {
  if (!s.hasWorkspace) return 'INQUIRY';
  if (s.suspended || !s.credentialsVerified) return 'TRIAL';
  return s.paidSubscriptionActive ? 'PAID' : 'VERIFIED';
}

/** Publication needs verification and nothing else: not a trial, not a payment, not a demo. */
export function canPublish(s: StageSignals): boolean {
  return s.hasWorkspace && s.credentialsVerified && !s.suspended;
}

export const paidUnverified = (s: StageSignals): boolean => s.hasWorkspace && s.paidSubscriptionActive && (!s.credentialsVerified || !!s.suspended);
