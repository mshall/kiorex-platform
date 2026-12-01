import { Injectable } from '@nestjs/common';
import { DentalCarePort, DentalHome, DentalPortError } from './dental-care.port';

/** Deterministic mock: the code `DENTAL-OK` links to patient `mock-patient`; any other code is refused. Used until the real adapter is approved (R-P0-10). */
@Injectable()
export class MockDentalCareAdapter implements DentalCarePort {
  readonly links = new Set<string>(); readonly requests: string[] = []; down = false;
  private check() { if (this.down) throw new DentalPortError('UNREACHABLE', 'dental clinic unreachable', true); }
  async redeem(orgRef: string, code: string, userRef: string) { this.check(); if (code.toUpperCase() !== 'DENTAL-OK') throw new DentalPortError('LINK_CODE_INVALID', 'the code is wrong, expired or already used'); this.links.add(`${orgRef}|mock-patient|${userRef}`); return { patientRef: 'mock-patient', clinicName: 'Nile Smile Dental (mock)' }; }
  async home(orgRef: string, patientRef: string, userRef: string): Promise<DentalHome> {
    this.check(); if (!this.links.has(`${orgRef}|${patientRef}|${userRef}`)) throw new DentalPortError('NOT_LINKED', 'not linked');
    return { clinic: { id: orgRef, name: 'Nile Smile Dental (mock)' }, plans: [{ id: 'plan-mock', version: 1, state: 'PRESENTED', currency: 'EGP', totalMinor: 110000, phases: [{ phase: 1, items: [{ id: 'i1', procedureCode: 'KD-EXAM', status: 'PLANNED', sessionsPlanned: 1, sessionsDone: 0, priceMinor: 30000 }, { id: 'i2', procedureCode: 'KD-FILL-COMP', tooth: 16, surfaces: ['O'], status: 'PLANNED', sessionsPlanned: 1, sessionsDone: 0, priceMinor: 80000 }] }] }], appointments: [{ id: 'ap-mock', start: '2027-03-01T09:00:00.000Z', end: '2027-03-01T09:30:00.000Z', state: 'BOOKED', reason: 'Check-up' }], recalls: [{ id: 'rc-mock', kind: 'CHECKUP', dueOn: '2027-06-01' }] };
  }
  async requestAppointment(orgRef: string, patientRef: string, userRef: string, _note: string | undefined, key: string) { this.check(); if (!this.links.has(`${orgRef}|${patientRef}|${userRef}`)) throw new DentalPortError('NOT_LINKED', 'not linked'); const dup = this.requests.length > 0; this.requests.push(key); return { duplicate: dup }; }
  async revoke(orgRef: string, patientRef: string, userRef: string) { this.links.delete(`${orgRef}|${patientRef}|${userRef}`); }
}
