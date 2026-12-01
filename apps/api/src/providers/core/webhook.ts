import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { ProviderCallError } from './types';

/** Inbound webhook signature schemes used by the provider families. Constant-time compare; an optional timestamp window (replay by age); event-id replay is the ReplayStore's job. */
export type SignatureScheme = 'hmac-sha256-hex' | 'hmac-sha256-base64' | 'hmac-sha256-prefixed' | 'hmac-sha1-base64';
const eq = (a: string, b: string) => { const x = Buffer.from(a); const y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };
export const headerOf = (h: Record<string, unknown>, name: string): string => { const v = h[name.toLowerCase()] ?? h[name]; return Array.isArray(v) ? String(v[0] ?? '') : String(v ?? ''); };

export function computeSignature(scheme: SignatureScheme, secret: string, signed: string): string {
  const alg = scheme === 'hmac-sha1-base64' ? 'sha1' : 'sha256';
  const mac = createHmac(alg, secret).update(signed);
  return scheme.endsWith('base64') ? mac.digest('base64') : scheme === 'hmac-sha256-prefixed' ? `sha256=${mac.digest('hex')}` : mac.digest('hex');
}
export function verifySignature(o: { scheme: SignatureScheme; secret: string; signed: string; received: string }): boolean {
  return !!o.secret && !!o.received && eq(o.received, computeSignature(o.scheme, o.secret, o.signed));
}
/** Throws BAD_SIGNATURE; with `timestampHeader` also refuses an event older (or newer) than `toleranceSec`. */
export function assertSignedWebhook(o: { scheme: SignatureScheme; secret: string; rawBody: string; headers: Record<string, unknown>; signatureHeader: string; timestampHeader?: string; toleranceSec?: number; nowSec?: number; signedPrefixFromTimestamp?: boolean }): void {
  const received = headerOf(o.headers, o.signatureHeader); let signed = o.rawBody;
  if (o.timestampHeader) {
    const ts = headerOf(o.headers, o.timestampHeader);
    if (!/^\d{9,12}$/.test(ts)) throw new ProviderCallError('BAD_SIGNATURE');
    const now = o.nowSec ?? Math.floor(Date.now() / 1000);
    if (Math.abs(now - Number(ts)) > (o.toleranceSec ?? 300)) throw new ProviderCallError('BAD_SIGNATURE');
    if (o.signedPrefixFromTimestamp) signed = `${ts}.${o.rawBody}`;
  }
  if (!verifySignature({ scheme: o.scheme, secret: o.secret, signed, received })) throw new ProviderCallError('BAD_SIGNATURE');
}
export const eventHash = (eventId: string) => createHash('sha256').update(eventId).digest('hex');
export interface InboundEvent { eventId: string; type: string; ref?: string; tenantId?: string }
