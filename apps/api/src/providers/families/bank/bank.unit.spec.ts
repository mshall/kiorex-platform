import { bankFeedFamily as fam, decimalToMinor, parseCamt053, parseMt940 } from './bank';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

const q = { accountRef: 'ACC1', from: '2026-12-01', to: '2026-12-31' };
const camt = `<Document><BkToCstmrStmt><Stmt><Ntry><NtryRef>REF-1</NtryRef><Amt Ccy="EGP">1500.50</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-12-01</Dt></BookgDt><NtryDtls><TxDtls><RmtInf><Ustrd>INV-1001   payment</Ustrd></RmtInf></TxDtls></NtryDtls></Ntry><Ntry><Amt Ccy="EGP">20.00</Amt><CdtDbtInd>DBIT</CdtDbtInd><Sts>BOOK</Sts><BookgDt><Dt>2026-12-02</Dt></BookgDt></Ntry><Ntry><Amt Ccy="EGP">99.00</Amt><CdtDbtInd>CRDT</CdtDbtInd><Sts>PDNG</Sts><BookgDt><Dt>2026-12-02</Dt></BookgDt></Ntry></Stmt></BkToCstmrStmt></Document>`;
const mt = ':20:STMT1\r\n:25:ACC1\r\n:28C:1/1\r\n:60F:C261130EGP1000,00\r\n:61:2612011201C1500,50NTRFNONREF//BANKREF\r\n:86:INV-1001 payment\r\n:61:2612020102D20,00NMSC\r\n:86:bank fee\r\n:62F:C261202EGP2480,50\r\n-';

describe('bank feed family (FIXTURE_TESTED)', () => {
  it('amount parsing is integer', () => { expect(decimalToMinor('1500,5')).toBe(150_050); expect(decimalToMinor('0.07')).toBe(7); expect(decimalToMinor('1e3')).toBeUndefined(); expect(decimalToMinor('-5')).toBeUndefined(); });
  it('camt.053: booked only, direction, minor units, remittance normalised, bank ref kept, hash id when none', () => {
    const t = parseCamt053(camt); expect(t).toHaveLength(2); expect(t[0]).toEqual({ txnId: 'REF-1', bookingDate: '2026-12-01', amountMinor: 150_050, direction: 'CREDIT', currency: 'EGP', remittance: 'INV-1001 payment' }); expect(t[1]).toMatchObject({ direction: 'DEBIT', amountMinor: 2000 }); expect(t[1].txnId).toMatch(/^h_[0-9a-f]{24}$/);
    expect(() => parseCamt053('<x/>')).toThrow(); expect(() => parseCamt053(camt.replace('CRDT', 'XXXX'))).toThrow();
  });
  it('mt940: credit, debit, narrative', () => {
    const t = parseMt940(mt); expect(t).toHaveLength(2); expect(t[0]).toMatchObject({ bookingDate: '2026-12-01', amountMinor: 150_050, direction: 'CREDIT', remittance: 'INV-1001 payment' }); expect(t[1]).toMatchObject({ direction: 'DEBIT', amountMinor: 2000 }); expect(() => parseMt940('nothing')).toThrow();
  });
  it('file adapter: lists the drop, de-duplicates across files, filters the range, fails closed without a source', async () => {
    const src = { list: async () => ['ACC1_20261201.xml', 'ACC1_20261202.xml', 'ACC2_x.xml', 'readme.pdf'], read: async () => camt };
    const a = build(fam.vendors.camt053_sftp, { host: 'sftp.bank.test', user: 'u', privateKey: 'x', directory: '/out/' }, [], 'sandbox', undefined, undefined, { bankFiles: src }).adapter;
    const r = await a.fetchTransactions(q); expect(r.transactions).toHaveLength(2); expect((await a.fetchTransactions({ ...q, from: '2026-12-02' })).transactions).toHaveLength(1);
    const bare = build(fam.vendors.camt053_sftp, { host: 'h', user: 'u', privateKey: 'x', directory: '/out' }, []).adapter; await expect(bare.fetchTransactions(q)).rejects.toMatchObject({ code: 'NOT_CONFIGURED' }); expect((await bare.health()).ok).toBe(false);
    await expect(a.fetchTransactions({ ...q, from: '2026-13-01x' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' }); await expect(a.fetchTransactions({ ...q, from: '2026-12-31', to: '2026-12-01' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
  });
  it('berlin group: booked only, signed amounts, headers, pagination limited to the same origin, bad shapes', async () => {
    const v = { baseUrl: 'https://xs2a.bank.example.test', accessToken: 'FAKE', consentId: 'consent-123456' };
    const page1 = { transactions: { booked: [{ transactionId: 'T1', bookingDate: '2026-12-01', transactionAmount: { currency: 'egp', amount: '1500.50' }, remittanceInformationUnstructured: 'INV-1001', creditorName: 'Never Shown' }, { bookingDate: '2026-12-02', transactionAmount: { currency: 'EGP', amount: '-20.00' } }], pending: [{ transactionAmount: { amount: '5.00' } }], _links: { next: { href: '/v1/accounts/ACC1/transactions?page=2&bookingStatus=booked' } } } };
    const page2 = { transactions: { booked: [{ transactionId: 'T3', bookingDate: '2026-12-03', transactionAmount: { currency: 'EGP', amount: '10.5' } }] } };
    const m = build(fam.vendors.berlin_group, v, [{ url: 'page=2', reply: { json: page2 } }, { url: '/transactions', reply: { json: page1 } }]);
    const r = await m.adapter.fetchTransactions(q); expect(r.transactions.map((t) => [t.txnId.startsWith('h_') ? 'hash' : t.txnId, t.direction, t.amountMinor])).toEqual([['T1', 'CREDIT', 150_050], ['hash', 'DEBIT', 2000], ['T3', 'CREDIT', 1050]]); expect(r.truncated).toBe(false);
    expect(JSON.stringify(r)).not.toMatch(/Never|pending/); expect(m.ft.calls[0].url).toContain('bookingStatus=booked'); expect(m.ft.calls[0].headers['consent-id']).toBe('consent-123456'); expect(m.ft.calls[0].headers.authorization).toBe('Bearer FAKE'); expect(m.ft.calls[0].headers['x-request-id']).toBeTruthy();
    await expect(build(fam.vendors.berlin_group, v, [{ url: '/transactions', reply: { json: { transactions: { booked: [], _links: { next: { href: 'https://evil.example.test/x' } } } } } }]).adapter.fetchTransactions(q)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(build(fam.vendors.berlin_group, v, [{ url: '/transactions', reply: { json: { transactions: {} } } }]).adapter.fetchTransactions(q)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(build(fam.vendors.berlin_group, v, [{ url: '/transactions', reply: { json: { transactions: { booked: [{ bookingDate: 'x', transactionAmount: { amount: '1' } }] } } } }]).adapter.fetchTransactions(q)).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(build(fam.vendors.berlin_group, v, [{ url: '/transactions', reply: { status: 401, json: {} } }]).adapter.fetchTransactions(q)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
  it('fixture: duplicates share a txnId, declines, scenarios, SIMULATED', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({} as never);
    const r = await run(rt, fam, fam.fixture, a, 'simulated', T1, 'fetchTransactions', {}, () => a.fetchTransactions(q)); expect(r.provenance).toBe('SIMULATED'); expect(r.value.transactions.map((t) => t.txnId)).toEqual(['fx-1', 'fx-2', 'fx-1']);
    expect((await a.fetchTransactions({ ...q, accountRef: 'A#decline' })).transactions).toEqual([]); await expect(a.fetchTransactions({ ...q, accountRef: 'A#down' })).rejects.toMatchObject({ code: 'PROVIDER_UNAVAILABLE' });
  });
});
