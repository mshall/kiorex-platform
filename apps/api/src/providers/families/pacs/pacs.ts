import { adapterMeta, type AdapterDef, type FamilyDef } from '../../core/family';
import { ScenarioGate, scenarioOf } from '../../core/scenario';
import { vendorHttp } from '../../core/transport';
import { ProviderCallError, type Idem, type ProviderPort } from '../../core/types';

/**
 * PACS / DICOMweb port (E45). Search returns STUDY LEVEL FACTS ONLY (study UID, accession number, modality, date, instance count): no patient name, no patient id, no pixel data. Viewer links are
 * built from validated UIDs only. Storing uses STOW-RS (or Orthanc /instances) and is idempotent through the idempotency key (and DICOM SOP instance identity at the PACS).
 */
export interface StudySummary { studyInstanceUid: string; accessionNumber?: string; modality?: string; studyDate?: string; instanceCount?: number }
export interface StudySearch { accessionNumber?: string; modality?: string; studyDate?: string; limit?: number }
export interface PacsPort extends ProviderPort {
  searchStudies(q: StudySearch): Promise<{ studies: StudySummary[] }>;
  studyViewerUrl(i: { studyInstanceUid: string }): Promise<{ url: string }>;
  storeInstance(i: Idem & { dicom: Buffer }): Promise<{ stored: boolean; alreadyStored: boolean; sopInstanceUid?: string }>;
}
export const UID = /^[0-9]+(\.[0-9]+){1,30}$/; const UID_MAX = 64;
export const validUid = (u: string) => UID.test(u) && u.length <= UID_MAX;
const tag = (o: any, t: string): string | undefined => { const v = o?.[t]?.Value?.[0]; return v === undefined || v === null ? undefined : typeof v === 'object' ? undefined : String(v); };
const date = (d?: string) => (d && /^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : undefined);
const lim = (n?: number) => String(Math.max(1, Math.min(100, Math.trunc(n ?? 20))));
const viewer = (base: string | undefined, uid: string) => { if (!validUid(uid)) throw new ProviderCallError('INVALID_REQUEST'); if (!base) throw new ProviderCallError('NOT_CONFIGURED'); return { url: `${base.replace(/\/+$/, '')}/viewer?StudyInstanceUIDs=${uid}` }; };
const isDicom = (b: Buffer) => b.length > 132 && b.subarray(128, 132).toString('latin1') === 'DICM';

const fixture: AdapterDef<PacsPort> = {
  meta: adapterMeta('pacs', 'fixture', 'Deterministic PACS fixture', 'fixture', 'Accession numbers starting ACC return one CT study, others none; #decline = no result; transport scenarios #timeout #flaky #down #malformed'),
  build: () => { const gate = new ScenarioGate(); const seen = new Set<string>(); return {
    async searchStudies(q) { gate.enter(scenarioOf(q.accessionNumber), q.accessionNumber ?? ''); if (/#decline/.test(q.accessionNumber ?? '') || !(q.accessionNumber ?? '').startsWith('ACC')) return { studies: [] }; return { studies: [{ studyInstanceUid: '1.2.826.0.1.3680043.8.498.1', accessionNumber: q.accessionNumber, modality: q.modality ?? 'CT', studyDate: '2026-11-30', instanceCount: 120 }] }; },
    async studyViewerUrl(i) { return viewer('https://viewer.fixture.test', i.studyInstanceUid); },
    async storeInstance(i) { if (!isDicom(i.dicom)) throw new ProviderCallError('INVALID_REQUEST'); const k = i.dicom.subarray(0, 256).toString('hex'); const dup = seen.has(k); seen.add(k); return { stored: true, alreadyStored: dup, sopInstanceUid: '1.2.3.4' }; },
    health: async () => ({ ok: true }),
  }; },
};

const dicomweb: AdapterDef<PacsPort> = {
  meta: adapterMeta('pacs', 'dicomweb', 'DICOMweb (QIDO-RS / STOW-RS)', 'vendor', 'DICOM PS3.18: GET {root}/studies?AccessionNumber&ModalitiesInStudy&limit with Accept application/dicom+json; POST {root}/studies multipart/related type=application/dicom; tags 0020000D, 00080050, 00080061, 00080020, 00201208, 00081199'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ authorization: `Bearer ${c.values.bearerToken}` }) });
    return {
      async searchStudies(q) {
        const query: Record<string, string> = { limit: lim(q.limit), includefield: '00080061,00201208' };
        if (q.accessionNumber) query.AccessionNumber = q.accessionNumber; if (q.modality) query.ModalitiesInStudy = q.modality; if (q.studyDate && /^\d{8}$/.test(q.studyDate)) query.StudyDate = q.studyDate;
        const r = await call({ path: '/studies', query, headers: { accept: 'application/dicom+json' } });
        if (r.status === 204 || (!Array.isArray(r.json) && Object.keys(r.json ?? {}).length === 0)) return { studies: [] }; // DICOMweb answers 204 (or an empty body) for no match
        if (!Array.isArray(r.json)) throw new ProviderCallError('BAD_RESPONSE', false, r.status);
        return { studies: r.json.map((o: any) => ({ studyInstanceUid: tag(o, '0020000D') ?? '', accessionNumber: tag(o, '00080050'), modality: tag(o, '00080061'), studyDate: date(tag(o, '00080020')), instanceCount: Number(tag(o, '00201208')) || undefined })).filter((s: StudySummary) => validUid(s.studyInstanceUid)) };
      },
      async studyViewerUrl(i) { return viewer(c.values.viewerUrl, i.studyInstanceUid); },
      async storeInstance(i) {
        if (!isDicom(i.dicom)) throw new ProviderCallError('INVALID_REQUEST'); const b = `kxboundary${i.idempotencyKey.replace(/[^A-Za-z0-9]/g, '').slice(0, 16)}`;
        const body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Type: application/dicom\r\n\r\n`), i.dicom, Buffer.from(`\r\n--${b}--\r\n`)]);
        const r = await call({ method: 'POST', path: '/studies', rawBytes: body, contentType: `multipart/related; type="application/dicom"; boundary=${b}`, headers: { accept: 'application/dicom+json' }, idempotencyKey: i.idempotencyKey });
        const failed = r.json?.['00081198']?.Value?.length > 0; const ok = r.json?.['00081199']?.Value?.[0];
        if (failed || !ok) throw new ProviderCallError('REJECTED', false, r.status); return { stored: true, alreadyStored: false, sopInstanceUid: tag(ok, '00081155') };
      },
      async health() { try { await call({ path: '/studies', query: { limit: '1' }, headers: { accept: 'application/dicom+json' } }); return { ok: true }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

const orthanc: AdapterDef<PacsPort> = {
  meta: adapterMeta('pacs', 'orthanc', 'Orthanc REST API', 'vendor', 'POST /tools/find {Level: Study, Query, Expand} -> [{MainDicomTags, ID}]; POST /instances (raw DICOM) -> {Status: Success|AlreadyStored}; basic auth (Orthanc book, REST API)'),
  build: (c) => {
    const call = vendorHttp({ transport: c.transport, baseUrl: c.values.baseUrl, headers: () => ({ authorization: `Basic ${Buffer.from(`${c.values.username}:${c.values.password}`).toString('base64')}` }) });
    return {
      async searchStudies(q) {
        const query: Record<string, string> = {}; if (q.accessionNumber) query.AccessionNumber = q.accessionNumber; if (q.studyDate && /^\d{8}$/.test(q.studyDate)) query.StudyDate = q.studyDate;
        const r = await call({ method: 'POST', path: '/tools/find', json: { Level: 'Study', Expand: true, Limit: Number(lim(q.limit)), Query: query } });
        if (!Array.isArray(r.json)) throw new ProviderCallError('BAD_RESPONSE', false, r.status);
        return { studies: r.json.map((s: any) => ({ studyInstanceUid: String(s?.MainDicomTags?.StudyInstanceUID ?? ''), accessionNumber: s?.MainDicomTags?.AccessionNumber || undefined, modality: q.modality, studyDate: date(s?.MainDicomTags?.StudyDate), instanceCount: undefined })).filter((s: StudySummary) => validUid(s.studyInstanceUid)) };
      },
      async studyViewerUrl(i) { return viewer(c.values.viewerUrl, i.studyInstanceUid); },
      async storeInstance(i) {
        if (!isDicom(i.dicom)) throw new ProviderCallError('INVALID_REQUEST');
        const r = await call({ method: 'POST', path: '/instances', rawBytes: i.dicom, contentType: 'application/dicom', idempotencyKey: i.idempotencyKey });
        const st = String(r.json?.Status ?? ''); if (st !== 'Success' && st !== 'AlreadyStored') throw new ProviderCallError('REJECTED', false, r.status); return { stored: true, alreadyStored: st === 'AlreadyStored' };
      },
      async health() { try { const r = await call({ path: '/system' }); return { ok: typeof r.json?.Version === 'string', code: typeof r.json?.Version === 'string' ? undefined : 'BAD_SYSTEM' }; } catch (e) { return { ok: false, code: (e as ProviderCallError).code }; } },
    };
  },
};

export const pacsFamily: FamilyDef<PacsPort> = {
  family: 'pacs', channel: 'pacs', label: 'PACS / DICOMweb', fixture, vendors: { dicomweb, orthanc }, readOnly: ['searchStudies', 'studyViewerUrl', 'health'],
  probe: (p) => p.searchStudies({ accessionNumber: 'ACC-PROBE', limit: 1 }),
};
