import { astmFrame, buildAck, buildOrm, labAnalyserFamily as fam, mllpUnwrap, mllpWrap, parseAstm, parseOru } from './lab';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';
import type { StreamRequest } from '../../core/transport';

const ORU = ['MSH|^~\\&|CHEM1|LABA|KIOREX|LAB|20261201101500||ORU^R01|MSG0001|P|2.5', 'PID|1||MRN123||Never^Shown^Name', 'OBR|1|ORD1|SMP2026120101|GLU^Glucose^L', 'OBX|1|NM|GLU^Glucose^L||5.6|mmol/L|3.9-6.1|N|||F|||20261201101000', 'OBX|2|NM|K^Potassium^L||6.8|mmol/L|3.5-5.1|HH|||P'].join('\r') + '\r';
const stream = (reply: Buffer, seen: StreamRequest[] = []) => async (r: StreamRequest) => { seen.push(r); return reply; };

describe('lab analyser family (FIXTURE_TESTED)', () => {
  it('parses ORU^R01: sample, results, flags, status; never touches PID', () => {
    const m = parseOru(ORU);
    expect(m).toMatchObject({ messageControlId: 'MSG0001', sampleId: 'SMP2026120101', instrument: 'CHEM1' }); expect(m.results).toHaveLength(2);
    expect(m.results[0]).toEqual({ code: 'GLU', name: 'Glucose', value: '5.6', unit: 'mmol/L', referenceRange: '3.9-6.1', abnormalFlag: 'N', status: 'FINAL', observedAt: '2026-12-01T10:10:00Z' });
    expect(m.results[1]).toMatchObject({ code: 'K', abnormalFlag: 'HH', status: 'PRELIMINARY' }); expect(JSON.stringify(m)).not.toContain('Never');
  });
  it('rejects what it cannot parse instead of guessing', () => {
    for (const bad of ['', 'garbage', ORU.replace('ORU^R01', 'ADT^A01'), ORU.replace('|F|||', '|Q|||'), 'MSH|^~\\&|A|B|C|D|2026||ORU^R01|X Y|P|2.5\rOBR|1||S1\rOBX|1|NM|G||1||||||F']) expect(() => parseOru(bad)).toThrow();
  });
  it('hl7 adapter: MLLP framing, ACK built for the result, order sent and acknowledged (AA), AR is not accepted, junk ack is BAD_RESPONSE', async () => {
    expect(mllpUnwrap(mllpWrap('MSH|x'))).toBe('MSH|x');
    const seen: StreamRequest[] = []; const a = build(fam.vendors.hl7_mllp, { host: 'lis.internal.test', port: '2575' }, [], 'sandbox', stream(mllpWrap(buildAck('KXk1', 'AA')), seen)).adapter;
    const ing = await a.ingestResult({ raw: mllpWrap(ORU).toString('latin1') }); expect(ing.message.sampleId).toBe('SMP2026120101'); expect(mllpUnwrap(Buffer.from(ing.ack, 'latin1'))).toContain('MSA|AA|MSG0001');
    expect(await a.sendOrder({ idempotencyKey: 'k1', sampleId: 'SMP1', testCodes: ['GLU', 'K'] })).toEqual({ accepted: true, ackCode: 'AA' });
    expect(seen[0]).toMatchObject({ host: 'lis.internal.test', port: 2575 }); const sent = mllpUnwrap(seen[0].payload); expect(sent).toContain('ORM^O01'); expect(sent.split('\r').filter((s) => s.startsWith('OBR'))).toHaveLength(2);
    expect((await build(fam.vendors.hl7_mllp, { host: 'h', port: '1' }, [], 'sandbox', stream(mllpWrap(buildAck('x', 'AR')))).adapter.sendOrder({ idempotencyKey: 'k', sampleId: 'S1', testCodes: ['GLU'] })).accepted).toBe(false);
    await expect(build(fam.vendors.hl7_mllp, { host: 'h', port: '1' }, [], 'sandbox', stream(Buffer.from('nope'))).adapter.sendOrder({ idempotencyKey: 'k', sampleId: 'S1', testCodes: ['GLU'] })).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    await expect(a.sendOrder({ idempotencyKey: 'k', sampleId: 'S1|x', testCodes: ['GLU'] })).rejects.toMatchObject({ code: 'INVALID_REQUEST' }); await expect(a.sendOrder({ idempotencyKey: 'k', sampleId: 'S1', testCodes: [] })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    expect(buildOrm({ idempotencyKey: 'k', sampleId: 'S', testCodes: ['A'], priority: 'S' }, 'C1')).toContain('|S\r');
  });
  it('astm: frame checksum, record parsing, order frames, ACK vs NAK', async () => {
    expect(astmFrame(1, 'L|1|N')).toBe('\x021L|1|N\r\x03' + (Array.from(Buffer.from('1L|1|N\r\x03')).reduce((x, y) => x + y, 0) % 256).toString(16).toUpperCase().padStart(2, '0') + '\r\n');
    const raw = ['H|\\^&|||ANALYZER9|||||||P|1', 'P|1', 'O|1|SMP77||^^^GLU|R', 'R|1|^^^GLU|5.1|mmol/L|3.9^6.1|N||F', 'L|1|N'].join('\r');
    expect(parseAstm(raw)).toMatchObject({ sampleId: 'SMP77', instrument: 'ANALYZER9', results: [{ code: 'GLU', value: '5.1', unit: 'mmol/L', referenceRange: '3.9-6.1', status: 'FINAL' }] }); expect(() => parseAstm('H|x\rL|1')).toThrow();
    const seen: StreamRequest[] = []; const ok = build(fam.vendors.astm, { host: 'h', port: '9100' }, [], 'sandbox', stream(Buffer.from([0x06]), seen)).adapter;
    expect(await ok.sendOrder({ idempotencyKey: 'k', sampleId: 'SMP78', testCodes: ['GLU'] })).toEqual({ accepted: true, ackCode: 'ACK' }); expect(seen[0].payload[0]).toBe(0x05); expect(seen[0].payload.toString('latin1')).toContain('O|1|SMP78||^^^GLU|R');
    expect((await build(fam.vendors.astm, { host: 'h', port: '9100' }, [], 'sandbox', stream(Buffer.from([0x15]))).adapter.sendOrder({ idempotencyKey: 'k', sampleId: 'S', testCodes: ['GLU'] })).accepted).toBe(false);
  });
  it('fixture: parses real text, orders, declines, scenarios, SIMULATED', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({ now: () => 1_700_000_000_000 } as never);
    expect((await a.ingestResult({ raw: ORU })).message.results).toHaveLength(2); await expect(a.ingestResult({ raw: 'junk' })).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
    const i = { idempotencyKey: 'k', sampleId: 'S1', testCodes: ['GLU'] }; expect(await run(rt, fam, fam.fixture, a, 'simulated', T1, 'sendOrder', i, () => a.sendOrder(i))).toMatchObject({ provenance: 'SIMULATED', value: { accepted: true } });
    expect((await a.sendOrder({ ...i, sampleId: 'S#decline' })).ackCode).toBe('AR'); await expect(a.sendOrder({ ...i, sampleId: 'S#timeout' })).rejects.toMatchObject({ code: 'TIMEOUT' });
  });
});
