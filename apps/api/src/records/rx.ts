import { createHmac } from 'node:crypto';
import { cfg } from '../common/config';
import { safeEqual } from '../common/crypto';
import { unavailable } from '../common/errors';
import { rxSecretProblem } from '../common/security';

/**
 * Prescription verification QR (KXM-RC-02 / CL03, hardened by eRx P0-4). The QR carries only an opaque signed token: never patient or drug data.
 * A pharmacist scans it and calls GET /rx/verify?t=<token>, which answers validity + issuing clinic id + signed date.
 *
 * `kxrx2.<recordId>.<purpose>.<issuedAtMs>.<expiresAtMs>.<audience>.<mac>` (all base36 numbers):
 *  - expires: `exp` is inside the MAC; the verifier refuses an expired token (status EXPIRED) and the issuer caps it at the prescription validity;
 *  - bound: `purpose` is Q (patient QR) or O (pharmacy order); `audience` is `any` or one pharmacy id (then the verifier must present p=<pharmacyId>);
 *  - revocable: the record carries `rxTokensRevokedAt`; a token issued at or before that instant is dead (patient revoke, amended prescription);
 *  - the MAC also binds the record's signing time, so a re-signed (amended) prescription invalidates every older token by itself.
 * Legacy `kxrx1.<recordId>.<mac24>` tokens (never expiring) still verify until signedAt + RX_LEGACY_TOKEN_DAYS, then answer UNKNOWN.
 */
export type RxPurpose = 'Q' | 'O';
export const RX_AUDIENCE_ANY = 'any';
export interface RxTokenClaims { recordId: string; purpose: RxPurpose; issuedAtMs: number; expiresAtMs: number; audience: string }

function secret(): string {
  const p = rxSecretProblem();
  if (p) throw unavailable('RX_VERIFY_NOT_CONFIGURED', 'Prescription verification is not available'); // never issue or verify on a dev/placeholder secret outside local development
  return cfg().rxVerifySecret;
}
const macOf = (c: RxTokenClaims, signedAt: string) =>
  createHmac('sha256', secret()).update(`rx2:${c.recordId}:${signedAt}:${c.purpose}:${c.issuedAtMs}:${c.expiresAtMs}:${c.audience}`).digest('base64url').slice(0, 32);
const legacyMac = (recordId: string, signedAt: string) => createHmac('sha256', secret()).update(`rx1:${recordId}:${signedAt}`).digest('base64url').slice(0, 24);

/** Issues a v2 token. `expiresAtMs` is clamped to `maxExpiresAtMs` (the prescription validity) when given. */
export function rxToken(recordId: string, signedAt: Date, o: { purpose?: RxPurpose; audience?: string; ttlMs?: number; maxExpiresAtMs?: number | null; now?: number; notBeforeMs?: number } = {}): { token: string; claims: RxTokenClaims } {
  const purpose = o.purpose ?? 'Q';
  const audience = o.audience && o.audience !== RX_AUDIENCE_ANY ? o.audience : RX_AUDIENCE_ANY;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(audience)) throw new Error('invalid audience');
  const now = Math.max(o.now ?? Date.now(), (o.notBeforeMs ?? 0) + 1);
  const ttl = o.ttlMs ?? (purpose === 'O' ? cfg().rxOrderTokenTtlHours : cfg().rxTokenTtlHours) * 3_600_000;
  const claims: RxTokenClaims = { recordId, purpose, issuedAtMs: now, expiresAtMs: Math.min(now + ttl, o.maxExpiresAtMs ?? Number.MAX_SAFE_INTEGER), audience };
  const mac = macOf(claims, signedAt.toISOString());
  return { token: `kxrx2.${recordId}.${purpose}.${claims.issuedAtMs.toString(36)}.${claims.expiresAtMs.toString(36)}.${audience}.${mac}`, claims };
}

export type ParsedRxToken = { v: 2; claims: RxTokenClaims; mac: string } | { v: 1; recordId: string; mac: string };
/** Record ids are `kx_rec_*` for vault records and seed ids such as `demo_rec_*` for demo data: the HMAC, not the id shape, is what authenticates a token. */
export function parseRxToken(token: string): ParsedRxToken | null {
  if (typeof token !== 'string' || token.length > 300) return null;
  const m2 = /^kxrx2\.([A-Za-z0-9_-]{3,64})\.([QO])\.([0-9a-z]{6,12})\.([0-9a-z]{6,12})\.([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9_-]{32})$/.exec(token);
  if (m2) {
    const issuedAtMs = parseInt(m2[3]!, 36); const expiresAtMs = parseInt(m2[4]!, 36);
    if (!Number.isSafeInteger(issuedAtMs) || !Number.isSafeInteger(expiresAtMs)) return null;
    return { v: 2, claims: { recordId: m2[1]!, purpose: m2[2] as RxPurpose, issuedAtMs, expiresAtMs, audience: m2[5]! }, mac: m2[6]! };
  }
  const m1 = /^kxrx1\.([A-Za-z0-9_-]{3,64})\.([A-Za-z0-9_-]{24})$/.exec(token);
  return m1 ? { v: 1, recordId: m1[1]!, mac: m1[2]! } : null;
}
export const rxTokenValid = (p: ParsedRxToken, signedAt: Date): boolean => p.v === 2 ? safeEqual(macOf(p.claims, signedAt.toISOString()), p.mac) : safeEqual(legacyMac(p.recordId, signedAt.toISOString()), p.mac);
/** Legacy token (never expiring) test helper and the only way a kxrx1 token is minted: tests of the deprecation window. */
export const legacyRxToken = (recordId: string, signedAt: Date) => `kxrx1.${recordId}.${legacyMac(recordId, signedAt.toISOString())}`;
export const rxVerifyUrl = (token: string) => `${cfg().rxVerifyBase}?t=${encodeURIComponent(token)}`;
/** What the app renders as a QR code. */
export const rxQrPayload = (token: string) => rxVerifyUrl(token);
