/** Facility facts shown to patients. Accreditation appears ONLY from a VERIFIED, unexpired record that states its expiry; otherwise `NOT_VERIFIED`. Self-declared fields are labelled as such. */
export interface FacilityRow { verification: string; accreditationBody?: string | null; accreditationScope?: unknown; accreditationValidUntil?: Date | null; licenceNo?: string | null; verifiedAt?: Date | null; hours?: unknown; homeCollection?: boolean; branches?: unknown; lat?: number | null; lng?: number | null }
export type Accreditation = { status: 'VERIFIED'; body: string; validUntil: string; scopeTests: string[] | null; verifiedAt: string | null } | { status: 'NOT_VERIFIED'; reason: 'NO_RECORD' | 'NOT_VERIFIED' | 'EXPIRED' | 'REVOKED' | 'NO_EXPIRY_STATED' | 'NO_BODY' };
export function accreditationOf(f: FacilityRow | null | undefined, now = new Date()): Accreditation {
  if (!f) return { status: 'NOT_VERIFIED', reason: 'NO_RECORD' };
  if (f.verification === 'REVOKED') return { status: 'NOT_VERIFIED', reason: 'REVOKED' };
  if (f.verification !== 'VERIFIED') return { status: 'NOT_VERIFIED', reason: f.verification === 'EXPIRED' ? 'EXPIRED' : 'NOT_VERIFIED' };
  if (!f.accreditationBody) return { status: 'NOT_VERIFIED', reason: 'NO_BODY' };
  if (!f.accreditationValidUntil) return { status: 'NOT_VERIFIED', reason: 'NO_EXPIRY_STATED' };
  if (f.accreditationValidUntil.getTime() <= now.getTime()) return { status: 'NOT_VERIFIED', reason: 'EXPIRED' };
  return { status: 'VERIFIED', body: f.accreditationBody, validUntil: f.accreditationValidUntil.toISOString(), scopeTests: Array.isArray(f.accreditationScope) ? (f.accreditationScope as string[]) : null, verifiedAt: f.verifiedAt?.toISOString() ?? null };
}
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
/** Open now from declared hours ('HH:MM-HH:MM' per weekday, lab-local `utcOffsetMin`); null when hours are not declared. Declared, not verified. */
export function openNow(hours: unknown, now = new Date(), utcOffsetMin = 120): boolean | null {
  if (!hours || typeof hours !== 'object') return null;
  const local = new Date(now.getTime() + utcOffsetMin * 60_000);
  const spans = (hours as Record<string, unknown>)[DAYS[local.getUTCDay()]];
  if (!Array.isArray(spans)) return null;
  const m = local.getUTCHours() * 60 + local.getUTCMinutes();
  return spans.some((s) => { const x = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(String(s)); return !!x && m >= +x[1] * 60 + +x[2] && m < +x[3] * 60 + +x[4]; });
}
export function distanceKm(a: { lat: number; lng: number }, b: { lat?: number | null; lng?: number | null }): number | null {
  if (typeof b.lat !== 'number' || typeof b.lng !== 'number') return null;
  const R = 6371; const r = (d: number) => (d * Math.PI) / 180; const dLat = r(b.lat - a.lat); const dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}
