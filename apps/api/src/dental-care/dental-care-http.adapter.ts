import { DentalCarePort, DentalHome, DentalPortError } from './dental-care.port';

/**
 * Real adapter for the Kiorly Dental API service plane (`/v1/service/*`). It needs DENTAL_API_BASE_URL and a service credential (DENTAL_SERVICE_TOKEN) that the Dental API accepts for
 * the organisation: until Kiorex Passport issues that credential this adapter is NOT used (DENTAL_CARE_MODE defaults to mock). Tested against a stub server only; not verified against a live clinic.
 */
export class HttpDentalCareAdapter implements DentalCarePort {
  constructor(private readonly base = process.env.DENTAL_API_BASE_URL ?? '', private readonly token = process.env.DENTAL_SERVICE_TOKEN ?? '', private readonly timeoutMs = 8000) {}
  private async call<T>(method: 'GET' | 'POST', path: string, body: unknown, key?: string): Promise<T> {
    if (!this.base || !this.token) throw new DentalPortError('NOT_CONFIGURED', 'the dental clinic connection is not configured', true);
    const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      const res = await fetch(`${this.base.replace(/\/$/, '')}${path}`, { method, signal: ctl.signal, headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json', ...(key ? { 'idempotency-key': key } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
      const json = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      if (!res.ok) throw new DentalPortError(json.code ?? `HTTP_${res.status}`, json.message ?? res.statusText, res.status >= 500 || res.status === 429);
      return json as T;
    } catch (e) { if (e instanceof DentalPortError) throw e; throw new DentalPortError('UNREACHABLE', 'dental clinic unreachable', true); } finally { clearTimeout(timer); }
  }
  async redeem(orgRef: string, code: string, userRef: string, key: string) { const r = await this.call<{ patientRef: string; clinicName?: string }>('POST', '/v1/service/link/redeem', { code, kiorexUserRef: userRef, orgRef }, key); return { patientRef: r.patientRef, clinicName: r.clinicName ?? orgRef }; }
  home(orgRef: string, patientRef: string, userRef: string) { return this.call<DentalHome>('POST', '/v1/service/patient-home', { patientRef, kiorexUserRef: userRef, orgRef }); }
  requestAppointment(orgRef: string, patientRef: string, userRef: string, note: string | undefined, key: string) { return this.call<{ duplicate: boolean }>('POST', '/v1/service/appointment-request', { patientRef, kiorexUserRef: userRef, orgRef, ...(note ? { note } : {}) }, key); }
  async revoke(orgRef: string, patientRef: string, userRef: string, key: string) { await this.call('POST', '/v1/service/link/revoke', { patientRef, kiorexUserRef: userRef, orgRef }, key); }
}
