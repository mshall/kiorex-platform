import { pacsFamily as fam, validUid } from './pacs';
import { build, fakeRuntime, run, T1 } from '../../testing/harness';

const dcm = Buffer.concat([Buffer.alloc(128), Buffer.from('DICM'), Buffer.from('payload-bytes')]);
const qido = [{ '0020000D': { vr: 'UI', Value: ['1.2.840.113619.2.55.3'] }, '00080050': { vr: 'SH', Value: ['ACC-1'] }, '00080061': { vr: 'CS', Value: ['CT'] }, '00080020': { vr: 'DA', Value: ['20261130'] }, '00201208': { vr: 'IS', Value: [210] }, '00100010': { vr: 'PN', Value: [{ Alphabetic: 'Never^Shown' }] } }, { '0020000D': { vr: 'UI', Value: ['not-a-uid'] } }];

describe('PACS family (FIXTURE_TESTED)', () => {
  it('uid validation', () => { expect(validUid('1.2.840.1')).toBe(true); for (const b of ['', '1', '1.2.x', '1..2', "1.2';drop", '1.' + '2.'.repeat(40) + '3']) expect(validUid(b)).toBe(false); });
  it('dicomweb QIDO: query parameters, dicom+json accept, study facts only (no patient name), invalid UIDs dropped, 204 = empty', async () => {
    const m = build(fam.vendors.dicomweb, { baseUrl: 'https://pacs.example.test/dicom-web', bearerToken: 'FAKE', viewerUrl: 'https://viewer.example.test/' }, [{ url: '/studies?', reply: { json: qido } }]);
    const r = await m.adapter.searchStudies({ accessionNumber: 'ACC-1', modality: 'CT', limit: 500 });
    expect(r.studies).toEqual([{ studyInstanceUid: '1.2.840.113619.2.55.3', accessionNumber: 'ACC-1', modality: 'CT', studyDate: '2026-11-30', instanceCount: 210 }]); expect(JSON.stringify(r)).not.toContain('Never');
    expect(m.ft.last().url).toContain('AccessionNumber=ACC-1'); expect(m.ft.last().url).toContain('limit=100'); expect(m.ft.last().headers.accept).toBe('application/dicom+json'); expect(m.ft.last().headers.authorization).toBe('Bearer FAKE');
    expect(await m.adapter.studyViewerUrl({ studyInstanceUid: '1.2.3' })).toEqual({ url: 'https://viewer.example.test/viewer?StudyInstanceUIDs=1.2.3' }); await expect(m.adapter.studyViewerUrl({ studyInstanceUid: '1.2.3&x=1' })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    expect(await build(fam.vendors.dicomweb, { baseUrl: 'https://p.test', bearerToken: 'F' }, [{ url: '/studies', reply: { status: 200, body: '' } }]).adapter.searchStudies({})).toEqual({ studies: [] });
    await expect(build(fam.vendors.dicomweb, { baseUrl: 'https://p.test', bearerToken: 'F' }, [{ url: '/studies', reply: { json: { not: 'array' } } }]).adapter.searchStudies({})).rejects.toMatchObject({ code: 'BAD_RESPONSE' });
  });
  it('dicomweb STOW: multipart/related with application/dicom, stored sop uid, failure sequence rejected, non-DICOM refused locally', async () => {
    const ok = { '00081199': { Value: [{ '00081155': { vr: 'UI', Value: ['1.2.9.9'] } }] } };
    const m = build(fam.vendors.dicomweb, { baseUrl: 'https://p.test/dicom-web', bearerToken: 'F' }, [{ method: 'POST', url: '/studies', reply: { json: ok } }]);
    expect(await m.adapter.storeInstance({ idempotencyKey: 'k1', dicom: dcm })).toMatchObject({ stored: true, sopInstanceUid: '1.2.9.9' });
    expect(m.ft.last().headers['content-type']).toMatch(/^multipart\/related; type="application\/dicom"; boundary=kxboundary/); expect(m.ft.last().body).toContain('Content-Type: application/dicom'); expect(m.ft.last().headers['idempotency-key']).toBe('k1');
    await expect(m.adapter.storeInstance({ idempotencyKey: 'k', dicom: Buffer.from('not dicom') })).rejects.toMatchObject({ code: 'INVALID_REQUEST' });
    await expect(build(fam.vendors.dicomweb, { baseUrl: 'https://p.test', bearerToken: 'F' }, [{ url: '/studies', reply: { json: { '00081198': { Value: [{}] } } } }]).adapter.storeInstance({ idempotencyKey: 'k', dicom: dcm })).rejects.toMatchObject({ code: 'REJECTED' });
  });
  it('orthanc: find with Expand, basic auth, AlreadyStored, health reads the version', async () => {
    const v = { baseUrl: 'https://orthanc.example.test', username: 'ro', password: 'fakepw' };
    const m = build(fam.vendors.orthanc, v, [{ url: '/tools/find', reply: { json: [{ ID: 'abc', MainDicomTags: { StudyInstanceUID: '1.2.3.4', AccessionNumber: 'ACC-9', StudyDate: '20261201' } }] } }, { url: '/instances', reply: { json: { Status: 'AlreadyStored' } } }, { url: '/system', reply: { json: { Version: '1.12.4' } } }]);
    expect(await m.adapter.searchStudies({ accessionNumber: 'ACC-9' })).toEqual({ studies: [{ studyInstanceUid: '1.2.3.4', accessionNumber: 'ACC-9', modality: undefined, studyDate: '2026-12-01', instanceCount: undefined }] });
    expect(JSON.parse(m.ft.calls[0].body!)).toMatchObject({ Level: 'Study', Expand: true, Query: { AccessionNumber: 'ACC-9' } }); expect(m.ft.calls[0].headers.authorization).toBe(`Basic ${Buffer.from('ro:fakepw').toString('base64')}`);
    expect(await m.adapter.storeInstance({ idempotencyKey: 'k', dicom: dcm })).toMatchObject({ stored: true, alreadyStored: true }); expect((await m.adapter.health()).ok).toBe(true);
    await expect(build(fam.vendors.orthanc, v, [{ url: '/instances', reply: { json: { Status: 'Failure' } } }]).adapter.storeInstance({ idempotencyKey: 'k', dicom: dcm })).rejects.toMatchObject({ code: 'REJECTED' });
  });
  it('fixture: SIMULATED, scenarios, duplicate store reported', async () => {
    const rt = fakeRuntime(); const a = fam.fixture.build({} as never);
    expect(await run(rt, fam, fam.fixture, a, 'simulated', T1, 'searchStudies', {}, () => a.searchStudies({ accessionNumber: 'ACC-1' }))).toMatchObject({ provenance: 'SIMULATED', value: { studies: [{ modality: 'CT' }] } });
    expect((await a.searchStudies({ accessionNumber: 'ZZZ' })).studies).toEqual([]); expect((await a.searchStudies({ accessionNumber: 'ACC#decline' })).studies).toEqual([]); await expect(a.searchStudies({ accessionNumber: 'ACC#timeout' })).rejects.toMatchObject({ code: 'TIMEOUT' });
    expect((await a.storeInstance({ idempotencyKey: 'a', dicom: dcm })).alreadyStored).toBe(false); expect((await a.storeInstance({ idempotencyKey: 'b', dicom: dcm })).alreadyStored).toBe(true);
  });
});
