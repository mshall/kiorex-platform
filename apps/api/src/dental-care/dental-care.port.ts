/**
 * Port to Kiorly Dental (the patient-app plane of the Dental API). Kiorex proves who the patient is (Kiorex Passport session); Kiorly Dental proves that the
 * account is linked to that patient record and returns only what a patient may see. The adapter is a MOCK until the service credential is issued (R-P0-10).
 */
export const DENTAL_CARE_PORT = Symbol('DENTAL_CARE_PORT');
export interface DentalPlanView { id: string; version: number; state: string; phases: { phase: number; items: { id: string; procedureCode: string; tooth?: number; surfaces?: string[]; status: string; sessionsPlanned: number; sessionsDone: number; priceMinor: number | null }[] }[]; totalMinor: number | null; currency: string }
export interface DentalHome { clinic: { id: string; name: string }; plans: DentalPlanView[]; appointments: { id: string; start: string; end: string; state: string; reason: string }[]; recalls: { id: string; kind: string; dueOn: string }[] }
export class DentalPortError extends Error { constructor(readonly code: string, message: string, readonly transient = false) { super(message); } }
export interface DentalCarePort {
  /** Redeems a one-time code. Returns the patient reference and the clinic name, or throws DentalPortError('LINK_CODE_INVALID'). */
  redeem(orgRef: string, code: string, userRef: string, key: string): Promise<{ patientRef: string; clinicName: string }>;
  home(orgRef: string, patientRef: string, userRef: string): Promise<DentalHome>;
  requestAppointment(orgRef: string, patientRef: string, userRef: string, note: string | undefined, key: string): Promise<{ duplicate: boolean }>;
  revoke(orgRef: string, patientRef: string, userRef: string, key: string): Promise<void>;
}
