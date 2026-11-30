import { changeVerdict, DATA_SHARED_CODES, handoffCancelEnvelope, handoffStatus, toEligible } from './rx-choice.core';

describe('rx choice core (eRx P2-5)', () => {
  it('lists pharmacies by name only and drops every field that is not on the allow-list (no commission, rank or sponsorship can reach the patient)', () => {
    const out = toEligible([
      { id: 'b2', partnerId: 'reg_2', name: 'Zed Pharmacy', pickup: true, deliveryEnabled: false, commissionBps: 900, rank: 1, sponsored: true } as never,
      { id: 'a1', partnerId: 'reg_1', name: 'abc Pharmacy', pickup: false, deliveryEnabled: true, prepMinutes: 20 } as never,
      { id: 'x', partnerId: null, name: 'No registration' },
    ]);
    expect(out.map((p) => p.name)).toEqual(['abc Pharmacy', 'Zed Pharmacy']);
    for (const p of out) expect(Object.keys(p).sort()).toEqual(['deliveryEnabled', 'id', 'name', 'partnerId', 'pickup']);
    expect(JSON.stringify(out)).not.toMatch(/commission|rank|sponsor|900/i);
  });
  it('a change is allowed only when nothing was dispensed; unknown state fails closed', () => {
    expect(changeVerdict([{ found: true, dispensed: false }, { found: false, dispensed: false }])).toEqual({ ok: true });
    expect(changeVerdict([])).toEqual({ ok: true });
    expect(changeVerdict([{ found: true, dispensed: true }])).toEqual({ ok: false, code: 'RX_ALREADY_DISPENSED' });
    expect(changeVerdict(null)).toEqual({ ok: false, code: 'PHARMACY_STATE_UNKNOWN' });
  });
  it('hand-off status for the patient is a closed value', () => {
    expect(handoffStatus([])).toBe('NOT_SENT_BY_CLINIC');
    expect(handoffStatus([{ status: 'PARKED' }])).toBe('WAITING');
    expect(handoffStatus([{ status: 'FAILED' }])).toBe('WAITING');
    expect(handoffStatus([{ status: 'SENT' }])).toBe('DELIVERED');
    expect(handoffStatus([{ status: 'DEAD' }])).toBe('PROBLEM');
  });
  it('the hand-off cancellation is a contract PrescriptionCancelled with the patient-request code, a deterministic id and no names or drugs', () => {
    const i = { clinicId: 'cl_1', encounterId: 'enc_1', prescriptionId: 'enc_1:v2', version: 2, patientRef: 'pat_1', registrationId: 'reg_1', now: new Date('2026-11-30T10:00:00Z') };
    const a = handoffCancelEnvelope(i); const b = handoffCancelEnvelope({ ...i, now: new Date('2026-12-01T10:00:00Z') });
    expect(a.eventId).toBe(b.eventId);
    expect(handoffCancelEnvelope({ ...i, registrationId: 'reg_2' }).eventId).not.toBe(a.eventId);
    expect(a).toMatchObject({ type: 'PrescriptionCancelled', target: 'PHARMACY', data: { reasonCode: 'PATIENT_REQUEST', version: 2, prescriptionId: 'enc_1:v2', cancelledBy: { id: 'kiorex:patient' } } });
    expect(Object.keys(a.data).sort()).toEqual(['aggregateId', 'aggregateType', 'cancelledAt', 'cancelledBy', 'clinicId', 'encounterId', 'patientRef', 'prescriptionId', 'reasonCode', 'version']);
  });
  it('the shared-data list is closed and names no payment or commission data', () => {
    expect([...DATA_SHARED_CODES]).toEqual(['MEDICINES_AND_DOSES', 'PRESCRIBER_AND_CLINIC', 'PATIENT_REFERENCE', 'CONSENT_PROOF']);
  });
});
