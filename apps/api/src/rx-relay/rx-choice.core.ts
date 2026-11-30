import { createHash } from 'node:crypto';
import type { RelayEnvelope } from './rx-relay.core';

/**
 * eRx P2-5, pure rules for the patient's choice of pharmacy. No I/O.
 *  - What the patient is told is shared is a CLOSED list of codes (the apps translate them EN and AR); it mirrors what the Clinic's PrescriptionIssued event really carries.
 *  - The list of pharmacies the patient sees is sorted by name only. Nothing about commission, rates, ranking, sponsorship or distance-to-revenue is part of the shape.
 */
export const DATA_SHARED_CODES = ['MEDICINES_AND_DOSES', 'PRESCRIBER_AND_CLINIC', 'PATIENT_REFERENCE', 'CONSENT_PROOF'] as const;
export type DataSharedCode = (typeof DATA_SHARED_CODES)[number];

export interface EligiblePharmacy { id: string; partnerId: string; name: string; pickup: boolean; deliveryEnabled: boolean }
/** Whatever the partner listing returned: ONLY these fields survive (the allow-list is the guarantee that no commission or ranking field can leak to the patient). */
export function toEligible(list: Array<{ id: string; partnerId?: string | null; name: string; pickup?: boolean; deliveryEnabled?: boolean }>): EligiblePharmacy[] {
  return list
    .filter((p) => p && typeof p.id === 'string' && p.id && typeof p.name === 'string' && p.partnerId)
    .map((p) => ({ id: p.id, partnerId: p.partnerId as string, name: p.name, pickup: p.pickup === true, deliveryEnabled: p.deliveryEnabled === true }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id) || a.partnerId.localeCompare(b.partnerId));
}

export type HandoffState = { found: boolean; dispensed: boolean; inProgress?: boolean };
/** A change is allowed only while NOTHING was dispensed. Anything we could not learn is not "nothing dispensed" (fail closed). */
export function changeVerdict(states: HandoffState[] | null): { ok: true } | { ok: false; code: 'RX_ALREADY_DISPENSED' | 'PHARMACY_STATE_UNKNOWN' } {
  if (!states) return { ok: false, code: 'PHARMACY_STATE_UNKNOWN' };
  if (states.some((s) => s.dispensed)) return { ok: false, code: 'RX_ALREADY_DISPENSED' };
  return { ok: true };
}

export type HandoffStatus = 'NOT_SENT_BY_CLINIC' | 'WAITING' | 'DELIVERED' | 'PROBLEM';
/** What the patient is told about the hand-off to the CHOSEN pharmacy, from the status of its PrescriptionIssued rows (current version only). */
export function handoffStatus(rows: Array<{ status: string }>): HandoffStatus {
  if (!rows.length) return 'NOT_SENT_BY_CLINIC';
  if (rows.some((r) => r.status === 'SENT')) return 'DELIVERED';
  if (rows.some((r) => r.status === 'DEAD')) return 'PROBLEM';
  return 'WAITING';
}

/** The cancellation of a hand-off, in the Clinic's own PrescriptionCancelled shape (contracts 1.16.0), reason PATIENT_REQUEST, addressed to the pharmacy the patient moved away from. Deterministic event id: one per (prescription, pharmacy). */
export function handoffCancelEnvelope(i: { clinicId: string; encounterId: string; prescriptionId: string; version: number; patientRef: string; registrationId: string; now: Date }): RelayEnvelope {
  const eventId = `kxho_${createHash('sha256').update(`${i.clinicId}\u0000${i.prescriptionId}\u0000${i.registrationId}`).digest('hex').slice(0, 40)}`;
  const at = i.now.toISOString();
  return {
    eventId, type: 'PrescriptionCancelled', aggregateType: 'Prescription', aggregateId: i.prescriptionId, target: 'PHARMACY', occurredAt: at,
    data: { aggregateType: 'Prescription', aggregateId: i.prescriptionId, prescriptionId: i.prescriptionId, encounterId: i.encounterId, clinicId: i.clinicId, patientRef: i.patientRef, version: i.version, reasonCode: 'PATIENT_REQUEST', cancelledAt: at, cancelledBy: { id: 'kiorex:patient' } },
  };
}
