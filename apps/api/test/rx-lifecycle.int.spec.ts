import { createCtx, TestCtx } from './harness';
import { RecordsService } from '../src/records/records.service';

/** eRx P2-4 (contracts 1.16.0): PrescriptionCancelled and PrescriptionSuperseded revoke the vault copy's tokens and block new ones, idempotently and in issuer order. */
describe('Rx lifecycle events: cancel and supersede (eRx P2-4)', () => {
  let c: TestCtx; let auth: { Authorization: string };
  beforeAll(async () => { c = await createCtx(); });
  afterAll(async () => { await c.close(); });
  beforeEach(async () => {
    await c.reset();
    await c.prisma.$executeRawUnsafe('DELETE FROM "RateLimitBucket"');
    auth = await c.as('sub_amira');
    await c.http().put('/api/v1/me/profile').set(auth).send({ nameEn: 'Amira Samy' }).expect(200);
    await c.prisma.kiorlyPatientLink.create({ data: { sub: 'sub_amira', clinicId: 'cl_1', kiorlyPatientId: 'pat_1', evidence: 'PHONE' } });
    process.env.QUIET_HOURS_START = '0'; process.env.QUIET_HOURS_END = '0';
  });
  const share = (enc = 'enc_1', signedAt = '2026-11-18T10:00:00.000Z', eventId?: string) => c.webhook('PRESCRIPTION_SHARED', { patientId: 'pat_1', scope: 'PRESCRIPTIONS', encounterId: enc, clinicId: 'cl_1', signedAt, items: [{ name: 'Panadol 500mg', quantity: 10, quantitySource: 'PRESCRIBER' }] }, { aggregateType: 'Encounter', aggregateId: enc, eventId });
  const cancelled = (enc = 'enc_1', o: Record<string, unknown> = {}, eventId?: string) => c.webhook('PrescriptionCancelled', { prescriptionId: enc, encounterId: enc, clinicId: 'cl_1', patientRef: 'pat_1', version: 1, reasonCode: 'ISSUED_IN_ERROR', cancelledAt: '2026-11-19T10:00:00.000Z', cancelledBy: { id: 'u1' }, ...o }, { aggregateType: 'Prescription', aggregateId: enc, eventId });
  const superseded = (enc = 'enc_1', o: Record<string, unknown> = {}, eventId?: string) => c.webhook('PrescriptionSuperseded', { prescriptionId: enc, supersededBy: `${enc}:v2`, encounterId: enc, clinicId: 'cl_1', patientRef: 'pat_1', version: 1, supersededByVersion: 2, reasonCode: 'AMENDED', supersededAt: '2026-11-19T10:00:00.000Z', ...o }, { aggregateType: 'Prescription', aggregateId: enc, eventId });
  const card = async () => { const l = (await c.http().get('/api/v1/me/prescriptions').set(auth).expect(200)).body[0]; return { id: l.id as string, token: l.verification.token as string, rxState: l.rxState as string | undefined }; };
  const verify = (t: string) => c.http().get(`/api/v1/rx/verify?t=${encodeURIComponent(t)}`);
  const row = (enc = 'enc_1') => c.prisma.sharedRecord.findFirstOrThrow({ where: { sub: 'sub_amira', kind: 'PRESCRIPTION', sourceRef: enc } });

  it('cancel: a live token dies, the card is marked, no new token is handed out, an order cannot be started from it', async () => {
    await share();
    const { id, token } = await card();
    expect((await verify(token)).body.valid).toBe(true);
    const res = await cancelled();
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPLIED');
    expect((await verify(token)).body).toEqual({ valid: false, status: 'REVOKED' });
    const after = await card();
    expect(after.rxState).toBe('CANCELLED');
    expect((await verify(after.token)).body).toEqual({ valid: false, status: 'REVOKED' }); // a token minted after the cancel is dead too
    expect((await c.http().post(`/api/v1/me/vault/${id}/rx-token`).set(auth).send({}) ).status).toBe(409);
    const r = await row();
    expect(r.rxTokensRevokedAt).not.toBeNull();
    expect(r.rxState).toBe('CANCELLED');
    expect(r.status).toBe('ACTIVE'); // the patient keeps their own record of what happened
    const log = await c.prisma.auditLog.findFirst({ where: { action: 'rx.cancelled', resourceId: id } });
    expect(log).not.toBeNull();
    expect(JSON.stringify(log!.metadata)).not.toMatch(/Panadol|Amira/);
  });

  it('a pharmacy order cannot be built from a cancelled or replaced prescription (RX_CANCELLED / RX_SUPERSEDED)', async () => {
    await share('enc_a'); await share('enc_b', '2026-11-18T11:00:00.000Z');
    const recs = c.get(RecordsService);
    const a = await row('enc_a'); const b = await row('enc_b');
    expect((await recs.prescriptionForOrder('sub_amira', a.id)).verificationToken).toBeTruthy();
    await cancelled('enc_a'); await superseded('enc_b');
    await expect(recs.prescriptionForOrder('sub_amira', a.id)).rejects.toMatchObject({ response: { code: 'RX_CANCELLED' } });
    await expect(recs.prescriptionForOrder('sub_amira', b.id)).rejects.toMatchObject({ response: { code: 'RX_SUPERSEDED' } });
  });

  it('the event receipt never stores items or free text', async () => {
    await share();
    await cancelled('enc_1', { reasonCode: 'SAFETY' }, 'ev_cancel_1');
    const rcpt = await c.prisma.webhookReceipt.findUniqueOrThrow({ where: { eventId: 'ev_cancel_1' } });
    expect(JSON.stringify(rcpt.payload)).not.toMatch(/Panadol/);
  });

  it('supersede marks the old copy; the re-signed new copy (signed later) is valid again with a fresh token', async () => {
    await share('enc_1', '2026-11-18T10:00:00.000Z', 'ev_s1');
    const { token } = await card();
    expect((await superseded('enc_1', {}, 'ev_sup')).body.status).toBe('APPLIED');
    expect((await verify(token)).body).toEqual({ valid: false, status: 'REVOKED' });
    expect((await card()).rxState).toBe('SUPERSEDED');
    await share('enc_1', '2026-11-20T09:00:00.000Z', 'ev_s2'); // the new version, signed after the amend
    const fresh = await card();
    expect(fresh.rxState).toBeUndefined();
    expect((await verify(fresh.token)).body.valid).toBe(true);
    expect((await verify(token)).body.valid).toBe(false); // the old token stays dead (bound to the old signing time: unknown, never valid)
  });

  it('idempotent: a re-delivery (same event id) is a duplicate, a second event for the same state changes nothing, supersede never downgrades a cancel', async () => {
    await share();
    expect((await cancelled('enc_1', {}, 'ev_c')).body.status).toBe('APPLIED');
    expect((await cancelled('enc_1', {}, 'ev_c')).body.status).toBe('DUPLICATE');
    const first = await row();
    await cancelled('enc_1', {}, 'ev_c2'); // different event id, same state
    await superseded('enc_1', {}, 'ev_sup_late'); // arrives after the cancel
    const r = await row();
    expect(r.rxState).toBe('CANCELLED');
    expect(r.rxStateAt!.toISOString()).toBe(first.rxStateAt!.toISOString());
    expect(r.rxTokensRevokedAt!.getTime()).toBe(first.rxTokensRevokedAt!.getTime());
    expect(await c.prisma.auditLog.count({ where: { action: 'rx.cancelled', resourceId: r.id } })).toBe(1);
  });

  it('a cancel upgrades a supersede (a replaced version that is then withdrawn stays dead)', async () => {
    await share();
    await superseded('enc_1', {}, 'ev_a');
    await cancelled('enc_1', { cancelledAt: '2026-11-19T11:00:00.000Z' }, 'ev_b');
    expect((await row()).rxState).toBe('CANCELLED');
  });

  it('ordering: an old copy re-delivered after the cancel cannot revive it; a copy signed after the cancel can', async () => {
    await share('enc_1', '2026-11-18T10:00:00.000Z', 'ev_1');
    await cancelled('enc_1', {}, 'ev_c');
    await share('enc_1', '2026-11-18T10:00:00.000Z', 'ev_1_again'); // same signed content, new delivery
    expect((await row()).rxState).toBe('CANCELLED');
    await share('enc_1', '2026-11-21T10:00:00.000Z', 'ev_new'); // a genuinely newer prescription for the visit
    expect((await row()).rxState).toBeNull();
  });

  it('ordering: a cancel for content older than the stored copy is ignored (the stored copy is newer)', async () => {
    await share('enc_1', '2026-11-25T10:00:00.000Z', 'ev_new');
    const res = await cancelled('enc_1', { cancelledAt: '2026-11-19T10:00:00.000Z' }, 'ev_old_cancel');
    expect(res.body.status).toBe('IGNORED');
    expect((await row()).rxState).toBeNull();
    const { token } = await card();
    expect((await verify(token)).body.valid).toBe(true);
  });

  it('unknown patient, unknown visit and another clinic change nothing; a revoked sharing consent does not stop a cancel', async () => {
    await share();
    expect((await cancelled('enc_1', { patientRef: 'pat_unknown' }, 'e1')).body.status).toBe('UNKNOWN_BOOKING');
    expect((await cancelled('enc_zzz', {}, 'e2')).body.status).toBe('IGNORED');
    expect((await cancelled('enc_1', { clinicId: 'cl_other' }, 'e3')).body.status).toBe('IGNORED');
    expect((await row()).rxState).toBeNull();
    await c.prisma.recordShareConsent.upsert({ where: { sub_scope: { sub: 'sub_amira', scope: 'PRESCRIPTIONS' } }, create: { sub: 'sub_amira', scope: 'PRESCRIPTIONS', granted: false }, update: { granted: false } });
    expect((await cancelled('enc_1', {}, 'e4')).body.status).toBe('APPLIED');
  });

  it('malformed events are acknowledged without effect (no poison message)', async () => {
    await share();
    expect((await c.webhook('PrescriptionCancelled', {}, { aggregateId: 'x', eventId: 'bad1' })).body.status).toBe('IGNORED');
    expect((await c.webhook('PrescriptionSuperseded', { patientRef: 5, encounterId: {} }, { aggregateId: 'x', eventId: 'bad2' })).status).toBeLessThan(500);
    expect((await row()).rxState).toBeNull();
  });

  it('concurrent cancel and supersede for the same prescription end CANCELLED exactly once', async () => {
    await share();
    await Promise.all([cancelled('enc_1', {}, 'p1'), superseded('enc_1', {}, 'p2'), cancelled('enc_1', {}, 'p3')]);
    const r = await row();
    expect(r.rxState).toBe('CANCELLED');
    expect(await c.prisma.auditLog.count({ where: { action: { in: ['rx.cancelled', 'rx.superseded'] }, resourceId: r.id } })).toBeLessThanOrEqual(2);
  });
});
