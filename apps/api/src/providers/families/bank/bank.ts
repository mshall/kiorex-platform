import { createHash } from 'node:crypto';
import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type ProviderPort } from '../../core/types';

/**
 * Bank statement feed port (E32). Output is NORMALISED, de-duplicable transactions in integer minor units; counterparty names, IBANs and free text beyond a 140-character remittance reference are NOT
 * returned. A transaction is reported only when the bank marked it BOOKED; pending items never reach reconciliation. `txnId` is the bank's id when it gives one, else a hash of date, amount, direction and reference.
 */
export interface BankTxn { txnId: string; bookingDate: string; amountMinor: number; direction: 'CREDIT' | 'DEBIT'; currency: string; remittance?: string }
export interface FeedQuery { accountRef: string; from: string; to: string }
export interface BankFeedPort extends ProviderPort { fetchTransactions(q: FeedQuery): Promise<{ transactions: BankTxn[]; truncated: boolean }> }
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const chk = (q: FeedQuery, ref = /^[A-Za-z0-9_.:-]{1,64}$/) => { if (!DATE.test(q.from) || !DATE.test(q.to) || q.from > q.to || !ref.test(q.accountRef)) throw new ProviderCallError('INVALID_REQUEST'); };
export const decimalToMinor = (v: unknown): number | undefined => { const m = /^(\d{1,12})(?:[.,](\d{1,2}))?$/.exec(String(v ?? '').trim()); return m ? Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0') || 0) : undefined; };
const id = (d: string, a: number, dir: string, ref: string) => `h_${createHash('sha256').update([d, a, dir, ref].join('|')).digest('hex').slice(0, 24)}`;
const rem = (s: unknown) => (typeof s === 'string' && s.trim() ? s.replace(/\s+/g, ' ').trim().slice(0, 140) : undefined);
const inRange = (t: BankTxn, q: FeedQuery) => t.bookingDate >= q.from && t.bookingDate <= q.to;

const fixture: AdapterDef<BankFeedPort> = {
  meta: adapterMeta('bank_feed', 'fixture', 'Deterministic statement fixture', 'fixture', 'Three booked transactions on the range start; accountRef containing #decline returns none; #timeout #flaky #down #malformed scenarios; duplicates are the same txnId'),
  build: () => { const gate = new ScenarioGate(); return {
    async fetchTransactions(q) { chk(q, /^[A-Za-z0-9_.:#-]{1,64}$/); gate.enter(scenarioOf(q.accountRef), q.accountRef); if (/#decline/.test(q.accountRef)) return { transactions: [], truncated: false };
      return { truncated: false, transactions: [{ txnId: 'fx-1', bookingDate: q.from, amountMinor: 150_000, direction: 'CREDIT', currency: 'EGP', remittance: 'INV-1001' }, { txnId: 'fx-2', bookingDate: q.from, amountMinor: 20_000, direction: 'DEBIT', currency: 'EGP', remittance: 'bank fee' }, { txnId: 'fx-1', bookingDate: q.from, amountMinor: 150_000, direction: 'CREDIT', currency: 'EGP', remittance: 'INV-1001' }] }; },
    health: async () => ({ ok: true }),
  }; },
};

const MAX_PAGES = 10;
const berlin: AdapterDef<BankFeedPort> = {
  meta: adapterMeta('bank_feed', 'berlin_group', 'Berlin Group NextGenPSD2 XS2A AIS', 'vendor', 'GET /v1/accounts/{id}/transactions?dateFrom&dateTo&bookingStatus=booked with Authorization, Consent-ID, X-Request-ID; transactions.booked[], transactionAmount.amount signed decimal, _links.next (Berlin Group NextGenPSD2 XS2A framework)'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ authorization: `Bearer ${c.values.accessToken}`, 'consent-id': c.values.consentId }) });
    return {
      async fetchTransactions(q) {
        chk(q); const out: BankTxn[] = []; let path = `/v1/accounts/${encodeURIComponent(q.accountRef)}/transactions`; let query: Record<string, string> | undefined = { dateFrom: q.from, dateTo: q.to, bookingStatus: 'booked' }; let pages = 0; let more = false;
        while (path && pages < MAX_PAGES) {
          const j: any = (await call({ path, query, headers: { 'x-request-id': `${c.now()}-${pages}-${q.accountRef}`.slice(0, 36).replace(/[^A-Za-z0-9-]/g, '-') } })).json; pages++;
          const booked = j?.transactions?.booked; if (!Array.isArray(booked)) throw new ProviderCallError('BAD_RESPONSE');
          for (const t of booked) {
            const amt = String(t?.transactionAmount?.amount ?? ''); const neg = amt.startsWith('-'); const minor = decimalToMinor(neg ? amt.slice(1) : amt); const date = String(t?.bookingDate ?? '');
            if (minor === undefined || !DATE.test(date)) throw new ProviderCallError('BAD_RESPONSE'); const direction = neg ? 'DEBIT' : 'CREDIT'; const remit = rem(t.remittanceInformationUnstructured);
            out.push({ txnId: typeof t.transactionId === 'string' && t.transactionId ? t.transactionId.slice(0, 64) : id(date, minor, direction, remit ?? ''), bookingDate: date, amountMinor: minor, direction, currency: String(t.transactionAmount.currency ?? '').toUpperCase().slice(0, 3), ...(remit ? { remittance: remit } : {}) });
          }
          const next: string | undefined = (j?.transactions?._links?.next?.href ?? j?._links?.next?.href); if (typeof next === 'string' && next) { const u: URL = new URL(next, c.values.baseUrl); if (u.origin !== new URL(c.values.baseUrl).origin) throw new ProviderCallError('BAD_RESPONSE'); path = `${u.pathname}`; query = Object.fromEntries(u.searchParams); } else path = '';
        }
        more = !!path; return { transactions: out.filter((t) => inRange(t, q)), truncated: more };
      },
      async health() { try { await call({ path: '/v1/accounts' }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

const tagText = (s: string, t: string) => new RegExp(`<${t}(?:\\s[^>]*)?>([^<]*)</${t}>`).exec(s)?.[1];
/** ISO 20022 camt.053 (bank-to-customer statement): booked entries only (Sts BOOK), amount in Amt with the Ccy attribute, CdtDbtInd, BookgDt/Dt, NtryRef or AcctSvcrRef, RmtInf/Ustrd. */
export function parseCamt053(xml: string): BankTxn[] {
  if (!/<BkToCstmrStmt[\s>]/.test(xml)) throw new ProviderCallError('BAD_RESPONSE');
  return [...xml.matchAll(/<Ntry>([\s\S]*?)<\/Ntry>/g)].map((m) => m[1]).filter((e) => /<Sts>(BOOK|<Cd>BOOK<\/Cd>)/.test(e) || tagText(e, 'Sts') === 'BOOK').map((e) => {
    const am = /<Amt Ccy="([A-Z]{3})">([^<]+)<\/Amt>/.exec(e); const minor = decimalToMinor(am?.[2]); const ind = tagText(e, 'CdtDbtInd'); const date = /<BookgDt>\s*<Dt>(\d{4}-\d{2}-\d{2})/.exec(e)?.[1];
    if (!am || minor === undefined || !date || (ind !== 'CRDT' && ind !== 'DBIT')) throw new ProviderCallError('BAD_RESPONSE');
    const direction = ind === 'CRDT' ? 'CREDIT' : 'DEBIT'; const remit = rem(tagText(e, 'Ustrd')); const ref = tagText(e, 'NtryRef') ?? tagText(e, 'AcctSvcrRef');
    return { txnId: ref ? ref.slice(0, 64) : id(date, minor, direction, remit ?? ''), bookingDate: date, amountMinor: minor, direction, currency: am[1], ...(remit ? { remittance: remit } : {}) } as BankTxn;
  });
}
/** SWIFT MT940: :61: value date YYMMDD, optional entry date, C/D (RC/RD reversals), amount with comma, then the :86: narrative. */
export function parseMt940(txt: string): BankTxn[] {
  if (!/:20:/.test(txt) || !/:6[0-2][FM]?:|:61:/.test(txt)) throw new ProviderCallError('BAD_RESPONSE');
  const out: BankTxn[] = []; const re = /:61:(\d{6})(\d{4})?(R?[CD])[A-Z]?([\d,]+)N\w{3}([^\r\n]*)(?:\r?\n:86:([\s\S]*?))?(?=\r?\n:\d{2}[A-Z]?:|\r?\n-|$)/g; let m: RegExpExecArray | null;
  while ((m = re.exec(txt))) {
    const date = `20${m[1].slice(0, 2)}-${m[1].slice(2, 4)}-${m[1].slice(4, 6)}`; const minor = decimalToMinor(m[4]); if (minor === undefined) throw new ProviderCallError('BAD_RESPONSE');
    const rc = m[3].replace('R', ''); const reversal = m[3].startsWith('R'); const direction = (rc === 'C') !== reversal ? 'CREDIT' : 'DEBIT'; const remit = rem((m[6] ?? m[5]).replace(/\?\d{2}/g, ' '));
    out.push({ txnId: id(date, minor, direction, `${m[5]}${remit ?? ''}`), bookingDate: date, amountMinor: minor, direction, currency: 'EGP', ...(remit ? { remittance: remit } : {}) });
  }
  return out;
}
const files: AdapterDef<BankFeedPort> = {
  meta: adapterMeta('bank_feed', 'camt053_sftp', 'camt.053 / MT940 statement files', 'vendor', 'ISO 20022 camt.053.001 BkToCstmrStmt entries and SWIFT MT940 :61:/:86: records, delivered as files to a bank drop; file access is injected (SFTP client or bucket)'),
  build: (c) => ({
    async fetchTransactions(q) {
      chk(q); const src = c.extra.bankFiles; if (!src) throw new ProviderCallError('NOT_CONFIGURED');
      const names = (await src.list(c.values.directory)).filter((n) => /\.(xml|sta|mt940|txt)$/i.test(n) && n.includes(q.accountRef)).sort(); const seen = new Set<string>(); const out: BankTxn[] = [];
      for (const n of names) { const body = await src.read(`${c.values.directory.replace(/\/+$/, '')}/${n}`); for (const t of /<BkToCstmrStmt/.test(body) ? parseCamt053(body) : parseMt940(body)) if (!seen.has(t.txnId)) { seen.add(t.txnId); out.push(t); } }
      return { transactions: out.filter((t) => inRange(t, q)), truncated: false };
    },
    async health() { const src = c.extra.bankFiles; if (!src) return { ok: false, code: 'FILE_SOURCE_NOT_WIRED' }; try { await src.list(c.values.directory); return { ok: true }; } catch { return { ok: false, code: 'NETWORK' }; } },
  }),
};

export const bankFeedFamily: FamilyDef<BankFeedPort> = {
  family: 'bank_feed', channel: 'bank_feed', label: 'Bank statement feeds', fixture, vendors: { berlin_group: berlin, camt053_sftp: files }, readOnly: ['fetchTransactions', 'health'],
  probe: (p) => p.fetchTransactions({ accountRef: 'PROBE', from: '2026-12-01', to: '2026-12-01' }),
};
