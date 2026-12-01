import { createConnection } from 'node:net';
import { outboundFetch } from '../../common/outbound-http';
import { mapStatus, vendorCodeOf } from '../../common/providers/http';
import { ProviderCallError } from './types';

/** HTTP transport is INJECTED into every adapter: production uses fetchTransport, tests use FixtureTransport (recorded exchanges). */
export interface HttpRequest { method: 'GET' | 'POST' | 'PUT' | 'DELETE'; url: string; headers: Record<string, string>; body?: string; /** binary body (DICOM); `body` then holds its latin1 view for logging-free inspection in tests */ bodyBytes?: Buffer; timeoutMs: number }
export interface HttpResponse { status: number; headers: Record<string, string>; body: string }
export type HttpTransport = (r: HttpRequest) => Promise<HttpResponse>;
/** Byte-stream transport for protocols that are not HTTP (clamd INSTREAM, HL7 MLLP, ASTM): write `payload`, read until `isComplete(buffer)` or the peer closes. */
export interface StreamRequest { host: string; port: number; payload: Buffer; timeoutMs: number; isComplete?: (b: Buffer) => boolean }
export type StreamTransport = (r: StreamRequest) => Promise<Buffer>;

export const fetchTransport: HttpTransport = async (r) => {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), r.timeoutMs);
  try {
    const res = await outboundFetch(r.url, { method: r.method, headers: r.headers, body: r.bodyBytes ? new Uint8Array(r.bodyBytes) : r.body, signal: ctl.signal });
    const headers: Record<string, string> = {}; res.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });
    return { status: res.status, headers, body: await res.text() };
  } catch (e) {
    throw new ProviderCallError((e as Error).name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', true);
  } finally { clearTimeout(t); }
};

export const tcpTransport: StreamTransport = (r) => new Promise((resolve, reject) => {
  const chunks: Buffer[] = []; let done = false;
  const fail = (code: 'TIMEOUT' | 'NETWORK') => { if (!done) { done = true; sock.destroy(); reject(new ProviderCallError(code, true)); } };
  const sock = createConnection({ host: r.host, port: r.port }, () => sock.write(r.payload));
  sock.setTimeout(r.timeoutMs, () => fail('TIMEOUT'));
  sock.on('data', (d) => { chunks.push(Buffer.from(d)); const all = Buffer.concat(chunks); if (r.isComplete?.(all) && !done) { done = true; sock.end(); resolve(all); } });
  sock.on('end', () => { if (!done) { done = true; resolve(Buffer.concat(chunks)); } });
  sock.on('error', () => fail('NETWORK'));
});

export interface VendorHttpOptions { transport: HttpTransport; baseUrl: string; timeoutMs?: number; headers?: () => Record<string, string> | Promise<Record<string, string>> }
export interface VendorCall { method?: HttpRequest['method']; path: string; json?: unknown; form?: Record<string, string>; rawBody?: string; rawBytes?: Buffer; contentType?: string; headers?: Record<string, string>; idempotencyKey?: string; query?: Record<string, string> }
export interface VendorJson { status: number; json: any; headers: Record<string, string>; vendorCode?: string }

/** One attempt of a vendor call: builds the request, maps HTTP failures to ProviderCallError (retryable or not), parses JSON. Retries, breaker and audit live in runtime.ts, not here. */
export function vendorHttp(o: VendorHttpOptions) {
  return async (c: VendorCall): Promise<VendorJson> => {
    const q = c.query ? `?${new URLSearchParams(c.query).toString()}` : '';
    const body = c.rawBytes ? c.rawBytes.toString('latin1') : c.form ? new URLSearchParams(c.form).toString() : c.rawBody ?? (c.json === undefined ? undefined : JSON.stringify(c.json));
    const ct = c.form ? 'application/x-www-form-urlencoded' : c.contentType ?? (c.json !== undefined ? 'application/json' : undefined);
    const headers: Record<string, string> = { accept: 'application/json', ...(ct ? { 'content-type': ct } : {}), ...(await o.headers?.()), ...c.headers };
    if (c.idempotencyKey) headers['idempotency-key'] = c.idempotencyKey;
    const res = await o.transport({ method: c.method ?? (body === undefined ? 'GET' : 'POST'), url: `${o.baseUrl.replace(/\/+$/, '')}${c.path.startsWith('/') ? '' : '/'}${c.path}${q}`, headers, body, ...(c.rawBytes ? { bodyBytes: c.rawBytes } : {}), timeoutMs: o.timeoutMs ?? 8000 });
    const lower: Record<string, string> = Object.fromEntries(Object.entries(res.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    if (res.status >= 200 && res.status < 300) {
      let json: any = {};
      if (res.body) { try { json = JSON.parse(res.body); } catch { throw new ProviderCallError('BAD_RESPONSE', false, res.status); } }
      return { status: res.status, json, headers: lower };
    }
    const m = mapStatus(res.status);
    throw new ProviderCallError(m.code, m.retryable, res.status, 1, vendorCodeOf(res.body));
  };
}

/** Adapter for legacy vendor senders that take a fetch-like function: routes them through the injected transport. */
export const transportAsFetch = (t: HttpTransport) => async (url: string, init: RequestInit = {}): Promise<Response> => {
  const headers: Record<string, string> = {}; new Headers(init.headers).forEach((v, k) => { headers[k] = v; });
  const r = await t({ method: (init.method ?? 'GET') as HttpRequest['method'], url, headers, body: typeof init.body === 'string' ? init.body : init.body ? String(init.body) : undefined, timeoutMs: 8000 });
  return new Response(r.body, { status: r.status, headers: r.headers });
};
