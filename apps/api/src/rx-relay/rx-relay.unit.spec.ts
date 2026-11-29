import { afterAttempt, classifyResponse, parseRxEvent, relayBackoffMs, RELAY_MAX_ATTEMPTS, splitPrescriptionId, targetsFor } from './rx-relay.core';

const ev = (type: string, data: Record<string, unknown> = {}) => ({ eventId: 'ev_1', type, aggregateType: 'Prescription', aggregateId: 'enc_1', occurredAt: '2026-11-30T10:00:00.000Z', data: { prescriptionId: 'enc_1', clinicId: 'cl_1', patientRef: 'pat_1', ...data } });

describe('rx relay core (eRx relay)', () => {
  it('splits the Clinic prescription id into encounter and version', () => {
    expect(splitPrescriptionId('enc_1')).toEqual({ encounterId: 'enc_1', version: 1 });
    expect(splitPrescriptionId('enc_1:v3')).toEqual({ encounterId: 'enc_1', version: 3 });
    expect(splitPrescriptionId('a:b:v12')).toEqual({ encounterId: 'a:b', version: 12 });
  });

  it('parses only the three relay types and never reshapes the payload', () => {
    const r = parseRxEvent(ev('PrescriptionCancelled', { version: 2, prescriptionId: 'enc_1:v2', reasonCode: 'SAFETY' }));
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.event).toMatchObject({ encounterId: 'enc_1', version: 2, clinicId: 'cl_1', type: 'PrescriptionCancelled' }); expect(r.event.envelope.data).toEqual({ prescriptionId: 'enc_1:v2', clinicId: 'cl_1', patientRef: 'pat_1', version: 2, reasonCode: 'SAFETY' }); expect(r.event.envelope.target).toBe('PHARMACY'); }
    expect(parseRxEvent(ev('PRESCRIPTION_SHARED'))).toEqual({ ok: false, code: 'NOT_A_RELAY_TYPE' });
    expect(parseRxEvent({ ...ev('PrescriptionIssued'), eventId: '' })).toEqual({ ok: false, code: 'EVENT_ID_REQUIRED' });
    expect(parseRxEvent({ ...ev('PrescriptionIssued'), data: [] })).toEqual({ ok: false, code: 'DATA_REQUIRED' });
    expect(parseRxEvent(ev('PrescriptionIssued', { clinicId: undefined }))).toEqual({ ok: false, code: 'CLINIC_ID_REQUIRED' });
    expect(parseRxEvent(ev('PrescriptionIssued', { prescriptionId: 'x'.repeat(201) }))).toEqual({ ok: false, code: 'PRESCRIPTION_ID_REQUIRED' });
  });

  it('routes Issued to chosen and previously served pharmacies only; lifecycle also to order holders; nothing bound = nobody', () => {
    const b = { chosen: ['pr_b'], issuedTo: ['pr_a'], orders: ['pr_c', 'pr_a'] };
    expect(targetsFor('PrescriptionIssued', b)).toEqual(['pr_a', 'pr_b']);
    expect(targetsFor('PrescriptionCancelled', b)).toEqual(['pr_a', 'pr_b', 'pr_c']);
    expect(targetsFor('PrescriptionSuperseded', b)).toEqual(['pr_a', 'pr_b', 'pr_c']);
    expect(targetsFor('PrescriptionIssued', { chosen: [], issuedTo: [], orders: ['pr_c'] })).toEqual([]);
    expect(targetsFor('PrescriptionCancelled', { chosen: [], issuedTo: [], orders: [] })).toEqual([]);
  });

  it('backs off 1s, 2s, 4s ... capped at 5 minutes', () => {
    expect([1, 2, 3, 4].map((a) => relayBackoffMs(a))).toEqual([2000, 4000, 8000, 16000]);
    expect(relayBackoffMs(0)).toBe(1000);
    expect(relayBackoffMs(20)).toBe(300_000);
    expect(relayBackoffMs(2, 1)).toBe(Math.round(4000 * 1.2));
  });

  it('classifies pharmacy answers: 2xx delivered, transient retried, other 4xx dead; bodies never leak past a closed code', () => {
    expect(classifyResponse(200, { accepted: true })).toEqual({ kind: 'SENT', outcome: 'acknowledged' });
    expect(classifyResponse(200, { accepted: true, duplicate: true })).toEqual({ kind: 'SENT', outcome: 'duplicate' });
    expect(classifyResponse(200, { accepted: true, ignored: true })).toEqual({ kind: 'SENT', outcome: 'ignored' });
    expect(classifyResponse(503, {})).toEqual({ kind: 'RETRY', error: 'HTTP_503' });
    expect(classifyResponse(429, {})).toEqual({ kind: 'RETRY', error: 'HTTP_429' });
    expect(classifyResponse(null, undefined, 'timeout')).toEqual({ kind: 'RETRY', error: 'NETWORK:timeout' });
    expect(classifyResponse(403, { code: 'STANDALONE_MODE', message: 'Amira Samy amoxicillin' })).toEqual({ kind: 'DEAD', error: 'HTTP_403:STANDALONE_MODE' });
    expect(classifyResponse(401, { code: 'BAD SIGNATURE!<script>' })).toEqual({ kind: 'DEAD', error: 'HTTP_401:BADSIGNATUREscript' });
  });

  it('afterAttempt: delivered, retry with the next attempt time, dead at the budget or on a refusal', () => {
    const now = new Date('2026-11-30T10:00:00.000Z');
    expect(afterAttempt({ kind: 'SENT', outcome: 'acknowledged' }, 2, now)).toEqual({ status: 'SENT', attempts: 3, outcome: 'acknowledged' });
    const r = afterAttempt({ kind: 'RETRY', error: 'HTTP_503' }, 0, now);
    expect(r).toMatchObject({ status: 'FAILED', attempts: 1, lastError: 'HTTP_503' });
    expect(r.nextAttemptAt!.getTime()).toBe(now.getTime() + 2000);
    expect(afterAttempt({ kind: 'RETRY', error: 'HTTP_503' }, RELAY_MAX_ATTEMPTS - 1, now)).toMatchObject({ status: 'DEAD', attempts: RELAY_MAX_ATTEMPTS });
    expect(afterAttempt({ kind: 'DEAD', error: 'HTTP_403' }, 0, now)).toMatchObject({ status: 'DEAD', attempts: 1 });
  });
});
