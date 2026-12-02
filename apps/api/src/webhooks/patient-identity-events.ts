import { validateEvent } from '@kiorex/contracts';

/**
 * Patient identity events from the Clinic (contracts 1.21.0). The contract carries opaque ids, closed codes, counts and timestamps only (never a name, phone, national id, date of birth,
 * address, e-mail or free text). Kiorex acts on three of them (merge, consent revoked and granted: ADR-102, identity-link-events.service) and acknowledges the rest; a valid event's (already minimal) envelope is kept in the receipt; an event that does not
 * match its contract is acknowledged too (never a 4xx/5xx: that would be retried forever) but its data is NOT stored, so an unexpected field can never put PII into the receipt store.
 */
export const PATIENT_IDENTITY_EVENT_TYPES: ReadonlySet<string> = new Set([
  'PatientRegistrationStarted', 'PatientRegistrationCompleted', 'PatientRegistrationFailed',
  'PatientIdentityCreated', 'PatientIdentityVerified', 'PatientIdentityMatched', 'PatientIdentityConflictDetected', 'PatientIdentityMerged',
  'PatientProfileUpdated', 'PatientRecordLinked', 'PatientConsentGranted', 'PatientConsentRevoked', 'PatientRelationshipCreated', 'PatientMigrationCompleted',
]);

export const isPatientIdentityEvent = (type: unknown): boolean => typeof type === 'string' && PATIENT_IDENTITY_EVENT_TYPES.has(type);

/** The envelope to keep in the receipt, and whether it matched the contract. */
export function patientIdentityReceiptPayload(env: { type: string; [k: string]: unknown }): { valid: boolean; payload: unknown; errors?: string[] } {
  const v = validateEvent(env.type, env);
  if (v.valid) return { valid: true, payload: env };
  return { valid: false, errors: ((v as { errors?: string[] }).errors ?? []).slice(0, 2), payload: { eventId: env.eventId, type: env.type, aggregateType: env.aggregateType, data: '[REDACTED: failed contract validation]' } };
}
