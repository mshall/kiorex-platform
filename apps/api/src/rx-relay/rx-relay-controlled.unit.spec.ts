import { parseRxEvent } from './rx-relay.core';

// E16 safety P0: a prescription with a controlled medicine is never relayed to a pharmacy, whatever the flag or policy says.
const issued = (items: unknown) => ({ eventId: 'ev_c', type: 'PrescriptionIssued', aggregateType: 'Prescription', aggregateId: 'enc_9', occurredAt: '2026-12-02T10:00:00.000Z', data: { prescriptionId: 'enc_9', clinicId: 'cl_1', items } });

describe('rx relay: controlled medicines are never relayed', () => {
  it.each([
    ['flag true', [{ drugName: 'A', controlled: true }]],
    ['one of several', [{ drugName: 'A', controlled: false }, { drugName: 'B', controlled: true }]],
    ['schedule text', [{ drugName: 'A', schedule: 'II' }]],
    ['narcotic class', [{ drugName: 'A', schedule: 'Narcotic' }]],
  ])('refuses PrescriptionIssued (%s)', (_n, items) => {
    expect(parseRxEvent(issued(items))).toEqual({ ok: false, code: 'CONTROLLED_NOT_PERMITTED' });
  });
  it('still relays a non-controlled prescription and never inspects lifecycle events', () => {
    expect(parseRxEvent(issued([{ drugName: 'A', controlled: false }, { drugName: 'B' }])).ok).toBe(true);
    expect(parseRxEvent({ ...issued([{ controlled: true }]), type: 'PrescriptionCancelled' }).ok).toBe(true);
  });
});
