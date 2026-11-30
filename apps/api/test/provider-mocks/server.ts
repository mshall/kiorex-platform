import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

/**
 * Local mock of a provider API for CONTRACT tests: a real HTTP server on 127.0.0.1 (random port), so an adapter is exercised through its real transport (timeouts, retries,
 * idempotency headers, auth headers, form encoding), never through an injected fake fetch. It records every request. NO real provider is ever contacted and no credential used here is real.
 */
export interface Rec { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; body: string; json: any; form: URLSearchParams | null }
export interface Reply { status?: number; json?: unknown; text?: string; headers?: Record<string, string> }
export type Handler = (r: Rec, n: number) => Reply | undefined | Promise<Reply | undefined>;
export interface MockServer { url: string; requests: Rec[]; set(h: Handler): void; close(): Promise<void>; calls(pathPrefix: string): Rec[] }

export async function startMock(initial: Handler): Promise<MockServer> {
  let handler = initial; const requests: Rec[] = [];
  const srv = createServer((req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', async () => {
      const body = Buffer.concat(chunks).toString('utf8'); const u = new URL(req.url ?? '/', 'http://x');
      const headers = Object.fromEntries(Object.entries(req.headers).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v ?? '')]));
      let json: any = null; try { json = body ? JSON.parse(body) : null; } catch { /* not json */ }
      const form = /x-www-form-urlencoded/.test(headers['content-type'] ?? '') ? new URLSearchParams(body) : null;
      const rec: Rec = { method: req.method ?? 'GET', path: u.pathname, query: u.searchParams, headers, body, json, form };
      requests.push(rec);
      const r = (await handler(rec, requests.length)) ?? { status: 404, json: { error: 'no such route' } };
      res.statusCode = r.status ?? 200;
      for (const [k, v] of Object.entries(r.headers ?? {})) res.setHeader(k, v);
      if (r.text !== undefined) res.end(r.text); else { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(r.json ?? {})); }
    });
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`, requests, set: (h) => { handler = h; },
    calls: (p) => requests.filter((r) => r.path.startsWith(p)),
    close: () => new Promise<void>((ok) => { srv.closeAllConnections?.(); srv.close(() => ok()); }),
  };
}

/** Idempotent-by-key helper: the first call computes, a repeat of the same Idempotency-Key returns the stored answer (what Stripe, Paymob and the neutral gateway do). */
export function idempotent() {
  const seen = new Map<string, Reply>();
  return (r: Rec, make: () => Reply): Reply => { const k = r.headers['idempotency-key']; if (!k) return make(); const hit = seen.get(`${r.path}|${k}`); if (hit) return hit; const out = make(); seen.set(`${r.path}|${k}`, out); return out; };
}
