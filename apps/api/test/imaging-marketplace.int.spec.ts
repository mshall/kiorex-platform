import { createCtx, TestCtx } from './harness';
import { MockImagingAdapter } from '../src/imaging/imaging-mock.adapter';

/** R-P0-10: imaging service type. Synthetic data, mocked radiology adapter, no network. */
describe('Imaging marketplace: verification, listing, referral-gated booking (contracts 1.19.0)', () => {
  let c: TestCtx; let mock: MockImagingAdapter; let auth: { Authorization: string }; let ops1: { Authorization: string }; let ops2: { Authorization: string };
  const FLAG = 'kiorex.radiology_bookings';
  const gate = (key: string) => c.http().put(`/api/v1/admin/flags/${key}/gate`).set(ops1).send({ gateId: 'TEST-FIXTURE-GATE', approver: 'test fixture', approvedOn: '2027-01-01', documentUrl: 'https://example.test/fixture' }).expect(200);
  const DIGEST = 'b'.repeat(64);
  const referral = (o: Record<string, unknown> = {}) => ({ referralId: 'rr_1', clinicId: 'cl_1', patientRef: 'pat_sub_amira', version: 1, modality: 'CT', priority: 'ROUTINE', issuedAt: new Date().toISOString(), validUntil: new Date(Date.now() + 30 * 86400_000).toISOString(), digestSha256: DIGEST, trustLevel: 'PLATFORM_ATTESTED', consentToken: 'ct_x', ...o });
  const send = (type: string, data: Record<string, unknown>) => c.webhook(type, data, { aggregateId: String(data.referralId), aggregateType: 'RadiologyReferral' });
  const verify = async (facilityId: string) => {
    const p = (await c.http().post(`/api/v1/admin/imaging/facility-review/${facilityId}/proposals`).set(ops1).send({ action: 'APPROVE' }).expect(201)).body;
    return (await c.http().post(`/api/v1/admin/imaging/facility-review/proposals/${p.id}/confirm`).set(ops2).expect(200)).body;
  };
  const slot = async (svc = 'mock-svc-ct', fac = 'mock-rad-1') => (await c.http().get(`/api/v1/imaging/facilities/${fac}/services/${svc}/slots`).set(auth).expect(200)).body.slots[0].startsAt as string;
  const book = async (b: Record<string, unknown> = {}) => c.http().post('/api/v1/imaging/bookings').set(auth).send({ facilityId: 'mock-rad-1', serviceId: 'mock-svc-ct', slotStartsAt: await slot(), referralId: 'rr_1', ...b });
  const unlockAndVerify = async () => { await gate(FLAG); await c.http().post('/api/v1/admin/imaging/facilities/sync').set(ops1).expect(200); await verify('mock-rad-1'); };

  beforeAll(async () => { c = await createCtx(); mock = c.get(MockImagingAdapter); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => {
    await c.reset(); mock.reset();
    auth = await c.as('sub_amira'); ops1 = await c.as('adm1', { roles: ['super_admin', 'ops_admin'] }); ops2 = await c.as('adm2', { roles: ['super_admin', 'ops_admin'] });
    await c.prisma.kiorlyPatientLink.upsert({ where: { sub_clinicId_kiorlyPatientId: { sub: 'sub_amira', clinicId: 'cl_1', kiorlyPatientId: 'pat_sub_amira' } }, create: { sub: 'sub_amira', clinicId: 'cl_1', kiorlyPatientId: 'pat_sub_amira', evidence: 'PHONE' }, update: {} });
  });

  it('flag OFF (default, launch-locked): search, listing and booking answer 403 FEATURE_DISABLED, a referral event stores nothing, own reads still work', async () => {
    for (const path of ['/imaging/facilities', '/imaging/facilities/mock-rad-1/services']) expect((await c.http().get(`/api/v1${path}`).set(auth)).body).toMatchObject({ code: 'FEATURE_DISABLED', key: FLAG });
    expect((await c.http().post('/api/v1/imaging/bookings').set(auth).send({ facilityId: 'x', serviceId: 'y', slotStartsAt: new Date(Date.now() + 86400_000).toISOString() })).status).toBe(403);
    await send('RadiologyReferralIssued', referral());
    expect(await c.prisma.imagingReferral.count()).toBe(0);
    expect((await c.http().get('/api/v1/imaging/bookings').set(auth).expect(200)).body).toEqual([]);
    expect((await c.http().get('/api/v1/me/imaging/referrals').set(auth).expect(200)).body.items).toEqual([]);
  });

  describe('verification (maker-checker)', () => {
    beforeEach(async () => { await gate(FLAG); await c.http().post('/api/v1/admin/imaging/facilities/sync').set(ops1).expect(200); });
    it('a sync never verifies; unverified centres are not listed and look like not-found', async () => {
      expect((await c.http().get('/api/v1/imaging/facilities').set(auth).expect(200)).body.items).toEqual([]);
      expect((await c.prisma.imagingFacilityRecord.findMany()).every((r) => r.verification === 'NOT_VERIFIED')).toBe(true);
      expect((await c.http().get('/api/v1/imaging/facilities/mock-rad-1/services').set(auth)).status).toBe(404);
    });
    it('the proposer cannot confirm; a different ops user can; the patient sees the centre with the modalities it may be listed for', async () => {
      const p = (await c.http().post('/api/v1/admin/imaging/facility-review/mock-rad-1/proposals').set(ops1).send({ action: 'APPROVE' }).expect(201)).body;
      expect((await c.http().post(`/api/v1/admin/imaging/facility-review/proposals/${p.id}/confirm`).set(ops1)).body.code).toBe('SECOND_PERSON_REQUIRED');
      expect((await c.http().post('/api/v1/admin/imaging/facility-review/mock-rad-1/proposals').set(ops2).send({ action: 'REJECT', note: 'x' })).body.code).toBe('PROPOSAL_PENDING');
      expect((await c.http().post(`/api/v1/admin/imaging/facility-review/proposals/${p.id}/confirm`).set(ops2).expect(200)).body).toMatchObject({ status: 'APPLIED', outcome: 'VERIFIED' });
      const list = (await c.http().get('/api/v1/imaging/facilities').set(auth).expect(200)).body.items;
      expect(list).toEqual([expect.objectContaining({ facilityId: 'mock-rad-1', modalities: ['XR', 'US', 'CT', 'MR'], referralRequired: true })]);
      expect((await c.http().get('/api/v1/imaging/facilities?modality=MG').set(auth).expect(200)).body.items).toEqual([]);
      expect((await c.http().get('/api/v1/imaging/facilities?modality=NOPE').set(auth)).status).toBe(400);
      expect(await c.prisma.auditLog.count({ where: { action: 'imaging.facility_decision_applied' } })).toBe(1);
    });
    it('a patient cannot use the ops routes; APPROVE with an expired licence is REFUSED; SUSPEND, REINSTATE and REVOKE follow the state rules', async () => {
      expect((await c.http().post('/api/v1/admin/imaging/facilities/sync').set(auth)).status).toBe(403);
      await c.prisma.imagingFacilityRecord.update({ where: { facilityId: 'mock-rad-2' }, data: { licenceValidUntil: new Date(Date.now() - 86400_000) } });
      const p = (await c.http().post('/api/v1/admin/imaging/facility-review/mock-rad-2/proposals').set(ops1).send({ action: 'APPROVE' }).expect(201)).body;
      expect((await c.http().post(`/api/v1/admin/imaging/facility-review/proposals/${p.id}/confirm`).set(ops2).expect(200)).body).toMatchObject({ status: 'REFUSED', outcome: 'LICENCE_MISSING_OR_EXPIRED' });
      await verify('mock-rad-1');
      const act = async (action: string) => { const q = (await c.http().post('/api/v1/admin/imaging/facility-review/mock-rad-1/proposals').set(ops1).send({ action, note: 'because' }).expect(201)).body; return (await c.http().post(`/api/v1/admin/imaging/facility-review/proposals/${q.id}/confirm`).set(ops2).expect(200)).body; };
      expect(await act('REINSTATE')).toMatchObject({ status: 'REFUSED', outcome: 'ILLEGAL_TRANSITION' });
      expect(await act('SUSPEND')).toMatchObject({ outcome: 'SUSPENDED' });
      expect((await c.http().get('/api/v1/imaging/facilities').set(auth).expect(200)).body.items).toEqual([]);
      expect(await act('REINSTATE')).toMatchObject({ outcome: 'VERIFIED' });
      expect(await act('REVOKE')).toMatchObject({ outcome: 'REVOKED' });
      expect((await c.http().get('/api/v1/imaging/facilities').set(auth).expect(200)).body.items).toEqual([]);
      expect((await c.http().post('/api/v1/admin/imaging/facility-review/mock-rad-1/proposals').set(ops1).send({ action: 'SUSPEND' })).body.code).toBe('NOTE_REQUIRED');
    });
    it('a lapsed facility licence removes the centre from listing without any edit; a missing radiation licence unlists only the ionising modalities', async () => {
      await verify('mock-rad-1');
      await c.prisma.imagingFacilityRecord.update({ where: { facilityId: 'mock-rad-1' }, data: { radiationLicenceValidUntil: new Date(Date.now() - 86400_000) } });
      expect((await c.http().get('/api/v1/imaging/facilities').set(auth).expect(200)).body.items[0].modalities).toEqual(['US', 'MR']);
      expect((await c.http().get('/api/v1/imaging/facilities/mock-rad-1/services').set(auth).expect(200)).body.items.map((s: any) => s.modality)).toEqual(['US']);
      await c.prisma.imagingFacilityRecord.update({ where: { facilityId: 'mock-rad-1' }, data: { licenceValidUntil: new Date(Date.now() - 1000) } });
      expect((await c.http().get('/api/v1/imaging/facilities').set(auth).expect(200)).body.items).toEqual([]);
      expect((await c.http().get('/api/v1/admin/imaging/facilities?verification=EXPIRED').set(ops1).expect(200)).body.map((f: any) => f.facilityId)).toContain('mock-rad-1');
    });
  });

  describe('listing gated on the four switches (most restrictive wins)', () => {
    beforeEach(unlockAndVerify);
    const svcIds = async () => (await c.http().get('/api/v1/imaging/facilities/mock-rad-1/services').set(auth).expect(200)).body.items.map((s: any) => s.serviceId).sort();
    it.each(['organization', 'branch', 'department', 'service'] as const)('the %s switch OFF hides the service and blocks booking; ON again restores it', async (level) => {
      expect(await svcIds()).toEqual(['mock-svc-ct', 'mock-svc-us', 'mock-svc-xr']);
      mock.state.services.find((s) => s.serviceId === 'mock-svc-ct')!.switches[level] = false;
      expect(await svcIds()).toEqual(['mock-svc-us', 'mock-svc-xr']);
      await send('RadiologyReferralIssued', referral());
      const r = await c.http().post('/api/v1/imaging/bookings').set(auth).send({ facilityId: 'mock-rad-1', serviceId: 'mock-svc-ct', slotStartsAt: new Date(Date.now() + 86400_000).toISOString(), referralId: 'rr_1' });
      expect(r.status).toBe(403); expect(r.body.code).toBe('MARKETPLACE_SWITCH_OFF'); expect(r.body.reasons).toEqual([`${level.toUpperCase()}_SWITCH_OFF`]);
      mock.state.services.find((s) => s.serviceId === 'mock-svc-ct')!.switches[level] = true;
      expect(await svcIds()).toContain('mock-svc-ct');
    });
    it('every listed service says a referral is required and self-booking is false', async () => {
      for (const s of (await c.http().get('/api/v1/imaging/facilities/mock-rad-1/services').set(auth).expect(200)).body.items) expect(s).toMatchObject({ referralRequired: true, selfBooking: false });
    });
  });

  describe('booking against a referral', () => {
    beforeEach(unlockAndVerify);
    it('self-booking is blocked for EVERY modality: no referral id is 403 REFERRAL_REQUIRED and nothing reaches the centre', async () => {
      for (const svc of ['mock-svc-xr', 'mock-svc-ct', 'mock-svc-us']) {
        const r = await c.http().post('/api/v1/imaging/bookings').set(auth).send({ facilityId: 'mock-rad-1', serviceId: svc, slotStartsAt: await slot(svc) });
        expect(r.status).toBe(403); expect(r.body.code).toBe('REFERRAL_REQUIRED');
      }
      expect(mock.state.sent).toBe(0); expect(await c.prisma.imagingBooking.count()).toBe(0);
    });
    it('a Clinic RadiologyReferralIssued for a LINKED patient is stored; unlinked is not; the opaque reference is not in the row', async () => {
      expect((await send('RadiologyReferralIssued', referral({ patientRef: 'pat_unknown' }))).body).toMatchObject({ status: 'UNKNOWN_BOOKING' });
      expect((await send('RadiologyReferralIssued', referral({ modality: 'LASER' }))).body.status).toBe('IGNORED');
      expect((await send('RadiologyReferralIssued', referral({ digestSha256: 'zz' }))).body.status).toBe('IGNORED');
      expect((await send('RadiologyReferralIssued', referral())).body.status).toBe('APPLIED');
      const mine = (await c.http().get('/api/v1/me/imaging/referrals').set(auth).expect(200)).body.items;
      expect(mine).toEqual([expect.objectContaining({ referralId: 'rr_1', modality: 'CT', status: 'ISSUED', booked: false, trustLevel: 'PLATFORM_ATTESTED' })]);
      expect(JSON.stringify(await c.prisma.imagingReferral.findMany())).not.toContain('ct_x'); // consent token never stored
    });
    it('happy path: books, the centre receives the digest and referral, the referral is spent, a second booking is refused, cancel frees it', async () => {
      await send('RadiologyReferralIssued', referral());
      const r = await book(); expect(r.status).toBe(201);
      expect(r.body).toMatchObject({ status: 'CONFIRMED', modality: 'CT', referralId: 'rr_1', referralVersion: 1 });
      const sent = [...mock.state.bookings.values()][0]!.req;
      expect(sent).toMatchObject({ sourceRef: r.body.id, patient: { externalId: 'sub_amira' }, referral: { referralId: 'rr_1', version: 1, digestSha256: DIGEST } });
      expect(JSON.stringify(sent)).not.toMatch(/Amira/); // no name travels
      expect((await book()).body.code).toBe('REFERRAL_ALREADY_BOOKED');
      expect((await c.http().get('/api/v1/me/imaging/referrals').set(auth)).body.items[0].booked).toBe(true);
      expect((await c.http().post(`/api/v1/imaging/bookings/${r.body.id}/cancel`).set(auth).expect(200)).body.status).toBe('CANCELLED');
      expect((await c.http().get('/api/v1/me/imaging/referrals').set(auth)).body.items[0].booked).toBe(false);
      expect((await book()).status).toBe(201);
    });
    it('refuses a wrong-modality, expired, cancelled, foreign or unknown referral; no money or commission fields exist on a booking', async () => {
      await send('RadiologyReferralIssued', referral({ referralId: 'rr_mr', modality: 'MR' }));
      expect((await book({ referralId: 'rr_mr' })).body.code).toBe('REFERRAL_MODALITY_MISMATCH');
      expect((await book({ referralId: 'rr_nope' })).body.code).toBe('REFERRAL_NOT_FOUND');
      await send('RadiologyReferralIssued', referral({ referralId: 'rr_old', validUntil: new Date(Date.now() - 1000).toISOString() }));
      expect((await book({ referralId: 'rr_old' })).body.code).toBe('REFERRAL_EXPIRED');
      await send('RadiologyReferralIssued', referral());
      await send('RadiologyReferralCancelled', { referralId: 'rr_1', clinicId: 'cl_1', patientRef: 'pat_sub_amira', version: 1, cancelledAt: new Date().toISOString(), reasonCode: 'CLINICAL_CHANGE' });
      expect((await book()).body.code).toBe('REFERRAL_NOT_ISSUED');
      await c.prisma.imagingReferral.create({ data: { id: 'kx_irf_other', referralId: 'rr_other', version: 1, sub: 'sub_someone_else', clinicId: 'cl_1', modality: 'CT', digestSha256: DIGEST, validUntil: new Date(Date.now() + 86400_000), issuedAt: new Date() } });
      expect((await book({ referralId: 'rr_other' })).body.code).toBe('REFERRAL_NOT_FOUND'); // IDOR: another patient's referral
      await send('RadiologyReferralIssued', referral({ referralId: 'rr_2' }));
      expect(Object.keys((await book({ referralId: 'rr_2' })).body).filter((k) => /price|fee|payment|commission|total/i.test(k))).toEqual([]);
    });
    it('an amended referral supersedes the old one: the old version is refused, the new one books, and a booking on a replaced referral is cancelled and the centre told', async () => {
      await send('RadiologyReferralIssued', referral());
      const b1 = (await book()).body;
      await send('RadiologyReferralSuperseded', { referralId: 'rr_1', supersededBy: 'rr_1:v2', clinicId: 'cl_1', patientRef: 'pat_sub_amira', version: 1, supersededByVersion: 2, supersededAt: new Date().toISOString(), reasonCode: 'AMENDED' });
      expect((await c.http().get(`/api/v1/imaging/bookings/${b1.id}`).set(auth).expect(200)).body).toMatchObject({ status: 'CANCELLED', cancelReason: 'REFERRAL_SUPERSEDED' });
      expect(mock.state.bookings.get(b1.id)!.cancelled).toBe(true);
      expect(mock.state.relayed).toHaveLength(1);
      expect(mock.state.relayed[0]).toMatchObject({ type: 'RadiologyReferralSuperseded', target: 'RADIOLOGY' });
      await send('RadiologyReferralIssued', referral({ referralId: 'rr_1:v2', version: 2, digestSha256: 'c'.repeat(64) }));
      expect((await c.http().get('/api/v1/me/imaging/referrals').set(auth)).body.items.map((r: any) => `${r.version}:${r.status}`).sort()).toEqual(['1:SUPERSEDED', '2:ISSUED']);
      expect((await book({ referralId: 'rr_1:v2' })).status).toBe(201);
      expect([...mock.state.bookings.values()].pop()!.req.referral).toMatchObject({ referralId: 'rr_1', version: 2, digestSha256: 'c'.repeat(64) });
    });
    it('a replayed event and another clinic cannot change a referral', async () => {
      await send('RadiologyReferralIssued', referral());
      expect(await c.prisma.imagingReferral.count()).toBe(1);
      expect((await c.webhook('RadiologyReferralIssued', referral(), { aggregateId: 'rr_1', aggregateType: 'RadiologyReferral', eventId: 'evt_dup' })).body.status).toBe('IGNORED'); // same (id, version) is first-writer-wins
      await send('RadiologyReferralCancelled', { referralId: 'rr_1', clinicId: 'cl_OTHER', patientRef: 'pat_sub_amira', version: 1, cancelledAt: new Date().toISOString() });
      expect((await c.prisma.imagingReferral.findFirst())!.status).toBe('ISSUED');
    });
    it('an unreachable centre is 503 and releases the referral; a refusal is 422; an unavailable slot is 409; a past slot is 400', async () => {
      await send('RadiologyReferralIssued', referral());
      const body = { facilityId: 'mock-rad-1', serviceId: 'mock-svc-ct', referralId: 'rr_1', slotStartsAt: await slot() };
      mock.state.refuseBook = 'CAPACITY'; expect((await c.http().post('/api/v1/imaging/bookings').set(auth).send(body)).status).toBe(422);
      mock.state.refuseBook = null; mock.state.outage = true;
      expect((await c.http().post('/api/v1/imaging/bookings').set(auth).send(body)).status).toBe(503);
      mock.state.outage = false;
      expect((await c.prisma.imagingReferral.findFirst())!.bookingId).toBeNull();
      expect((await c.http().post('/api/v1/imaging/bookings').set(auth).send({ ...body, slotStartsAt: new Date(Date.now() + 86400_000 + 7 * 60_000).toISOString() })).body.code).toBe('SLOT_UNAVAILABLE');
      expect((await c.http().post('/api/v1/imaging/bookings').set(auth).send({ ...body, slotStartsAt: new Date(Date.now() - 86400_000).toISOString() })).body.code).toBe('INVALID_SLOT');
      expect((await c.http().post('/api/v1/imaging/bookings').set(auth).send(body)).status).toBe(201);
    });
    it('another patient cannot read or cancel my booking; ops can list without the patient id', async () => {
      await send('RadiologyReferralIssued', referral());
      const b = (await book()).body; const other = await c.as('sub_other');
      expect((await c.http().get(`/api/v1/imaging/bookings/${b.id}`).set(other)).status).toBe(404);
      expect((await c.http().post(`/api/v1/imaging/bookings/${b.id}/cancel`).set(other)).status).toBe(404);
      const ops = (await c.http().get('/api/v1/admin/imaging/bookings').set(ops1).expect(200)).body;
      expect(ops).toHaveLength(1); expect(ops[0].sub).toBeUndefined();
    });
  });

  describe('switching the capability OFF later never cancels work in progress', () => {
    it('the booked examination stays readable and cancellable after the flag is turned off and after the centre is revoked', async () => {
      await unlockAndVerify(); await send('RadiologyReferralIssued', referral());
      const b = (await book()).body;
      await c.http().put(`/api/v1/admin/flags/${FLAG}`).set(ops1).send({ value: 'OFF', reason: 'test' });
      await c.prisma.imagingFacilityRecord.update({ where: { facilityId: 'mock-rad-1' }, data: { verification: 'REVOKED' } });
      expect((await c.http().get(`/api/v1/imaging/bookings/${b.id}`).set(auth).expect(200)).body.status).toBe('CONFIRMED');
      expect((await c.http().post(`/api/v1/imaging/bookings/${b.id}/cancel`).set(auth).expect(200)).body.status).toBe('CANCELLED');
    });
  });

  describe('report and critical events (service level; not routed from the webhook until a signed radiology source exists)', () => {
    it('a report release marks the patient\'s single open booking and keeps only a hash; ambiguity is not guessed', async () => {
      await unlockAndVerify(); await send('RadiologyReferralIssued', referral()); await send('RadiologyReferralIssued', referral({ referralId: 'rr_9' }));
      const svc = c.get((await import('../src/imaging/imaging-public')).ImagingService);
      const b1 = (await book()).body;
      expect(await svc.onReportReleased({ data: { reportId: 'rep_1', patientRef: 'sub_amira', contentHash: 'h'.repeat(64) } })).toBe('APPLIED');
      expect((await c.http().get(`/api/v1/imaging/bookings/${b1.id}`).set(auth)).body).toMatchObject({ status: 'REPORT_RELEASED', reportReleased: true });
      expect(await svc.onReportReleased({ data: { reportId: 'rep_2', patientRef: 'sub_amira', contentHash: 'h' } })).toBe('UNKNOWN_BOOKING');
      expect(await svc.onReportReleased({ data: { reportId: 'rep_3' } })).toBe('IGNORED');
      expect(await svc.onCriticalEscalated({ data: { findingId: 'f1', reportId: 'rep_1', toLevel: 2 } })).toBe('APPLIED');
      expect(await c.prisma.auditLog.count({ where: { action: 'imaging.critical_escalated' } })).toBe(1);
    });
    it('the webhook does not accept report events from the Clinic channel', async () => {
      await unlockAndVerify(); await send('RadiologyReferralIssued', referral()); const b = (await book()).body;
      await c.webhook('RadiologyReportReleased', { reportId: 'rep_x', versionNo: 1, organizationId: 'o', patientRef: 'sub_amira', contentHash: 'h', releasedAt: new Date().toISOString() }, { aggregateId: 'rep_x', aggregateType: 'RadiologyReport' });
      expect((await c.http().get(`/api/v1/imaging/bookings/${b.id}`).set(auth)).body.status).toBe('CONFIRMED');
    });
  });
});
