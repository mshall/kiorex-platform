import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';

/**
 * Lab analyser interface port (E45). Results arrive from the analyser or its middleware as HL7 v2 ORU^R01 (MLLP) or ASTM E1394 records; orders go out as ORM^O01 / ASTM O records. The parsers are PURE
 * (bytes in, normalised results out) and keep only what the lab module needs: sample id, test code, value, unit, reference range, abnormal flag, status. Patient demographics (PID names) are NEVER
 * read or returned: the sample id is the link. A message that does not parse is rejected, never guessed.
 */
export type ResultStatus = 'FINAL' | 'PRELIMINARY' | 'CORRECTED' | 'CANCELLED';
export interface LabResultLine { code: string; name?: string; value: string; unit?: string; referenceRange?: string; abnormalFlag?: string; status: ResultStatus; observedAt?: string }
export interface LabResultMessage { messageControlId: string; sampleId: string; instrument?: string; results: LabResultLine[] }
export interface OrderInput extends Idem { sampleId: string; testCodes: string[]; priority?: 'R' | 'S' }
export interface AnalyserPort extends ProviderPort {
  /** Parse one received message and build the acknowledgement frame to write back to the sender. */
  ingestResult(i: { raw: string }): Promise<{ message: LabResultMessage; ack: string }>;
  sendOrder(i: OrderInput): Promise<{ accepted: boolean; ackCode: string }>;
}

const SAFE = /^[A-Za-z0-9._-]{1,40}$/;
const STATUS: Record<string, ResultStatus> = { F: 'FINAL', P: 'PRELIMINARY', C: 'CORRECTED', X: 'CANCELLED', D: 'CANCELLED' };
const hl7Time = (t?: string) => (t && /^\d{8}(\d{4}(\d{2})?)?/.test(t) ? `${t.slice(0, 4)}-${t.slice(4, 6)}-${t.slice(6, 8)}${t.length >= 12 ? `T${t.slice(8, 10)}:${t.slice(10, 12)}:${t.slice(12, 14) || '00'}Z` : ''}` : undefined);

/** MLLP framing: 0x0B <message> 0x1C 0x0D. */
export const mllpWrap = (msg: string) => Buffer.from(`\x0b${msg}\x1c\r`, 'latin1');
export const mllpUnwrap = (b: Buffer): string => { const s = b.toString('latin1'); const a = s.indexOf('\x0b'); const e = s.indexOf('\x1c'); if (a < 0 || e < a) throw new ProviderCallError('BAD_RESPONSE'); return s.slice(a + 1, e); };
const mllpDone = (b: Buffer) => b.includes(0x1c);

export function parseOru(raw: string): LabResultMessage {
  const segs = raw.replace(/\n/g, '\r').split('\r').map((s) => s.trim()).filter(Boolean);
  const msh = segs[0]; if (!msh?.startsWith('MSH') || msh.length < 8) throw new ProviderCallError('BAD_RESPONSE');
  const fs = msh[3]; const cs = msh[4]; const f = msh.split(fs); // f[0]='MSH'; MSH-n = f[n-1] for n>=3
  if (!/^ORU\^R01/.test(f[8] ?? '')) throw new ProviderCallError('BAD_RESPONSE'); const id = f[9]; if (!id || !SAFE.test(id)) throw new ProviderCallError('BAD_RESPONSE');
  let sampleId = ''; const results: LabResultLine[] = [];
  for (const s of segs.slice(1)) {
    const x = s.split(fs);
    if (x[0] === 'OBR') sampleId = (x[3] ?? '').split(cs)[0] || (x[2] ?? '').split(cs)[0] || sampleId;
    else if (x[0] === 'OBX') {
      const [code, name] = (x[3] ?? '').split(cs); const st = STATUS[x[11] ?? ''];
      if (!code || !st) throw new ProviderCallError('BAD_RESPONSE');
      results.push({ code, ...(name ? { name } : {}), value: x[5] ?? '', ...(x[6] ? { unit: x[6].split(cs)[0] } : {}), ...(x[7] ? { referenceRange: x[7] } : {}), ...(x[8] ? { abnormalFlag: x[8] } : {}), status: st, observedAt: hl7Time(x[14]) });
    }
  }
  if (!sampleId || !SAFE.test(sampleId) || !results.length) throw new ProviderCallError('BAD_RESPONSE');
  return { messageControlId: id, sampleId, instrument: f[2]?.split(cs)[0] || undefined, results };
}
export const buildAck = (controlId: string, code: 'AA' | 'AE' | 'AR', now = new Date()) => `MSH|^~\\&|KIOREX|LAB|||${now.toISOString().replace(/\D/g, '').slice(0, 14)}||ACK|${controlId}-A|P|2.5\rMSA|${code}|${controlId}\r`;
export const buildOrm = (i: OrderInput, controlId: string, now = new Date()) => {
  if (!SAFE.test(i.sampleId) || !i.testCodes.length || !i.testCodes.every((c) => SAFE.test(c))) throw new ProviderCallError('INVALID_REQUEST');
  const ts = now.toISOString().replace(/\D/g, '').slice(0, 14);
  return `MSH|^~\\&|KIOREX|LAB|ANALYSER|LAB|${ts}||ORM^O01|${controlId}|P|2.5\rORC|NW|${i.sampleId}\r${i.testCodes.map((c, n) => `OBR|${n + 1}|${i.sampleId}|${i.sampleId}|${c}^^L|||${ts}|||||||||||||||||||${i.priority ?? 'R'}`).join('\r')}\r`;
};
export const parseAck = (raw: string): string => { const m = raw.replace(/\n/g, '\r').split('\r').find((x) => x.startsWith('MSA|')); const code = m?.split('|')[1]; if (!code || !/^(AA|AE|AR|CA|CE|CR)$/.test(code)) throw new ProviderCallError('BAD_RESPONSE'); return code; };

const ctl = (k: string) => `KX${k.replace(/[^A-Za-z0-9]/g, '').slice(0, 16)}`;
const hl7: AdapterDef<AnalyserPort> = {
  meta: adapterMeta('lab_analyser', 'hl7_mllp', 'HL7 v2 over MLLP', 'vendor', 'HL7 v2.5: ORU^R01 observation results (OBR-3 sample, OBX-3/5/6/7/8/11/14), ORM^O01 orders, ACK MSA; MLLP framing 0x0B..0x1C0x0D'),
  build: (c) => ({
    async ingestResult(i) { const message = parseOru(i.raw.includes('\x0b') ? mllpUnwrap(Buffer.from(i.raw, 'latin1')) : i.raw); return { message, ack: mllpWrap(buildAck(message.messageControlId, 'AA', new Date(c.now()))).toString('latin1') }; },
    async sendOrder(i) { const reply = await c.stream({ host: c.values.host, port: Number(c.values.port), payload: mllpWrap(buildOrm(i, ctl(i.idempotencyKey), new Date(c.now()))), timeoutMs: 8000, isComplete: mllpDone }); const code = parseAck(mllpUnwrap(reply)); return { accepted: code === 'AA' || code === 'CA', ackCode: code }; },
    async health() { return { ok: !!c.values.host && /^\d+$/.test(c.values.port ?? ''), code: c.values.host ? undefined : 'NOT_CONFIGURED' }; },
  }),
};

/** ASTM E1381 low-level framing: ENQ -> ACK, then <STX><frame#><text><CR><ETX><checksum:2 hex><CR><LF>, ACK each frame, EOT. Checksum = sum of bytes after STX through ETX, mod 256. */
const CHK = (s: string) => (Array.from(Buffer.from(s, 'latin1')).reduce((a, b) => a + b, 0) % 256).toString(16).toUpperCase().padStart(2, '0');
export const astmFrame = (n: number, text: string) => { const body = `${n % 8}${text}\r\x03`; return `\x02${body}${CHK(body)}\r\n`; };
export function parseAstm(raw: string): LabResultMessage {
  const recs = raw.replace(/\x02\d|\x03[0-9A-F]{2}\r?\n?|\x04|\x05|\x06/g, '').split(/\r|\n/).map((r) => r.trim()).filter(Boolean); let sampleId = ''; let instrument: string | undefined; const results: LabResultLine[] = [];
  for (const r of recs) {
    const x = r.split('|');
    if (x[0] === 'H') instrument = (x[4] ?? '').split('^')[0] || undefined;
    else if (x[0] === 'O') sampleId = (x[2] ?? '').split('^')[0] || (x[3] ?? '').split('^')[0] || sampleId;
    else if (x[0] === 'R') { const code = (x[2] ?? '').split('^')[3] || (x[2] ?? '').split('^')[0]; const st = STATUS[x[8] ?? 'F' as string] ?? STATUS[x[8]?.charAt(0) ?? '']; if (!code || !st) throw new ProviderCallError('BAD_RESPONSE'); results.push({ code, value: x[3] ?? '', ...(x[4] ? { unit: x[4] } : {}), ...(x[5] ? { referenceRange: x[5].replace('^', '-') } : {}), ...(x[6] ? { abnormalFlag: x[6] } : {}), status: st }); }
  }
  if (!sampleId || !SAFE.test(sampleId) || !results.length) throw new ProviderCallError('BAD_RESPONSE');
  return { messageControlId: `astm-${sampleId}`, sampleId, instrument, results };
}
const astm: AdapterDef<AnalyserPort> = {
  meta: adapterMeta('lab_analyser', 'astm', 'ASTM E1381/E1394', 'vendor', 'ASTM E1394 records H, P, O, R, L with E1381 framing (ENQ, STX, frame number, ETX, checksum, CR LF, ACK, EOT)'),
  build: (c) => ({
    async ingestResult(i) { const message = parseAstm(i.raw); return { message, ack: '\x06' }; },
    async sendOrder(i) {
      if (!SAFE.test(i.sampleId) || !i.testCodes.length || !i.testCodes.every((t) => SAFE.test(t))) throw new ProviderCallError('INVALID_REQUEST');
      const recs = ['H|\\^&|||KIOREX|||||||P|1', 'P|1', `O|1|${i.sampleId}||${i.testCodes.map((t) => `^^^${t}`).join('\\')}|${i.priority ?? 'R'}`, 'L|1|N'];
      const payload = Buffer.from(`\x05${recs.map((r, n) => astmFrame(n + 1, r)).join('')}\x04`, 'latin1');
      const reply = await c.stream({ host: c.values.host, port: Number(c.values.port), payload, timeoutMs: 8000 }); const ok = reply.includes(0x06) && !reply.includes(0x15);
      return { accepted: ok, ackCode: ok ? 'ACK' : 'NAK' };
    },
    async health() { return { ok: !!c.values.host && /^\d+$/.test(c.values.port ?? ''), code: c.values.host ? undefined : 'NOT_CONFIGURED' }; },
  }),
};

const fixture: AdapterDef<AnalyserPort> = {
  meta: adapterMeta('lab_analyser', 'fixture', 'Deterministic analyser fixture', 'fixture', 'ingestResult parses real HL7 text when given, else returns a canned glucose result; orders for sample ids containing #decline are rejected (AR); transport scenarios'),
  build: (c) => { const gate = new ScenarioGate(); return {
    async ingestResult(i) { try { const m = parseOru(i.raw); return { message: m, ack: buildAck(m.messageControlId, 'AA', new Date(c.now?.() ?? 0)) }; } catch { throw new ProviderCallError('BAD_RESPONSE'); } },
    async sendOrder(i) { gate.enter(scenarioOf(i.sampleId), i.idempotencyKey); return /#decline/.test(i.sampleId) ? { accepted: false, ackCode: 'AR' } : { accepted: true, ackCode: 'AA' }; },
    health: async () => ({ ok: true }),
  }; },
};

export const labAnalyserFamily: FamilyDef<AnalyserPort> = {
  family: 'lab_analyser', channel: 'lab_analyser', label: 'Lab analyser interfaces', fixture, vendors: { hl7_mllp: hl7, astm }, readOnly: ['ingestResult', 'health'],
  probe: (p) => p.sendOrder({ idempotencyKey: `probe-${Date.now()}`, sampleId: 'PROBE001', testCodes: ['GLU'] }),
};
