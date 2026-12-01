import type { HttpRequest, HttpResponse, HttpTransport } from '../core/transport';

/** Recorded-exchange transport for tests: exchanges are matched by method and URL substring (and optional body substring) and answered from the recording. Unmatched requests fail the test loudly. */
export interface Exchange { method?: string; url: string; body?: string; reply: Partial<HttpResponse> & { json?: unknown } | ((r: HttpRequest) => Partial<HttpResponse> & { json?: unknown }); times?: number }
export class FixtureTransport {
  calls: HttpRequest[] = [];
  constructor(private readonly exchanges: Exchange[]) {}
  readonly transport: HttpTransport = async (r) => {
    this.calls.push(r);
    const ex = this.exchanges.find((e) => (e.times === undefined || e.times > 0) && (!e.method || e.method === r.method) && r.url.includes(e.url) && (!e.body || (r.body ?? '').includes(e.body)));
    if (!ex) throw new Error(`FixtureTransport: no recorded exchange for ${r.method} ${r.url}`);
    if (ex.times !== undefined) ex.times -= 1;
    const rep = typeof ex.reply === 'function' ? ex.reply(r) : ex.reply;
    return { status: rep.status ?? 200, headers: rep.headers ?? {}, body: rep.json !== undefined ? JSON.stringify(rep.json) : rep.body ?? '' };
  };
  last() { return this.calls[this.calls.length - 1]; }
  /** No secret may appear in a URL when it belongs in a header (guard used by tests). */
  urls() { return this.calls.map((c) => c.url); }
}
