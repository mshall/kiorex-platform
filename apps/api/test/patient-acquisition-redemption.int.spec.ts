import { createHash } from 'node:crypto';
import { PatientAcquisitionService, signActivationRevoke } from '../src/patient-acquisition/patient-acquisition.service';
import { createCtx, TestCtx } from './harness';

/**
 * Real Postgres concurrency for ActivationRedemption:
 * - jti unique
 * - partial unique (sub, orgRef) WHERE status = REDEEMED
 * Redeem attribution must not imply clinical access.
 */
describe('patient-acquisition ActivationRedemption (Postgres)', () => {
  let c: TestCtx;
  const secret = 'int-test-activation-secret!!';

  beforeAll(async () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    c = await createCtx();
  });
  afterAll(async () => {
    await c.close();
  });
  beforeEach(async () => {
    await c.prisma.activationRedemption.deleteMany({});
  });

  const PHONE = '+201000000001';
  const bind = (orgRef: string, phone = PHONE) => createHash('sha256').update(`acq-recipient:${orgRef}:${phone}`).digest('hex');
  const who = (sub: string) => ({ sub, roles: [], phone: PHONE });
  const patientRef = () => createHash('sha256').update(`tenant:patient:${Date.now()}`).digest('hex');

  it('stores opaque patientRef and refuses a second REDEEMED row for the same sub+org with a different jti', async () => {
    const svc = c.get(PatientAcquisitionService);
    const pref = patientRef();
    const tokenA = svc.mintFixture({
      jti: `jti_a_${Date.now()}`,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_int_1',
      recipientBind: bind('org_hash_int_1'),
      patientRef: pref,
    });
    const tokenB = svc.mintFixture({
      jti: `jti_b_${Date.now()}`,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_int_1',
      recipientBind: bind('org_hash_int_1'),
      patientRef: pref,
    });

    await c.prisma.consentRecord.create({
      data: { sub: 'sub_acq_int', purpose: 'MARKETPLACE_PROCESSING', granted: true, version: 'v-test', source: 'app' },
    });

    const a = await svc.redeemConfirm(tokenA, who('sub_acq_int'));
    expect(a.clinicalAccessGranted).toBe(false);
    expect(a.patientRef).toBe(pref);

    await expect(svc.redeemConfirm(tokenB, who('sub_acq_int'))).rejects.toMatchObject({
      code: 'ALREADY_LINKED',
    });

    const count = await c.prisma.activationRedemption.count({
      where: { sub: 'sub_acq_int', orgRef: 'org_hash_int_1', status: 'REDEEMED' },
    });
    expect(count).toBe(1);
  });

  it('concurrent redeemConfirm of two jtIs for the same sub+org yields exactly one REDEEMED row', async () => {
    const svc = c.get(PatientAcquisitionService);
    const pref = patientRef();
    const orgRef = 'org_hash_int_race';
    const t1 = svc.mintFixture({
      jti: `jti_race_1_${Date.now()}`,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef,
      recipientBind: bind(orgRef),
      patientRef: pref,
    });
    const t2 = svc.mintFixture({
      jti: `jti_race_2_${Date.now()}`,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef,
      recipientBind: bind(orgRef),
      patientRef: pref,
    });

    await c.prisma.consentRecord.create({
      data: { sub: 'sub_acq_race', purpose: 'MARKETPLACE_PROCESSING', granted: true, version: 'v-test', source: 'app' },
    });

    const withTimeout = <T>(p: Promise<T>, ms: number) =>
      Promise.race([
        p,
        new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`redeemConfirm timed out after ${ms}ms`)), ms)),
      ]);
    const results = await Promise.allSettled([
      withTimeout(svc.redeemConfirm(t1, who('sub_acq_race')), 15_000),
      withTimeout(svc.redeemConfirm(t2, who('sub_acq_race')), 15_000),
    ]);
    const ok = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(ok.length).toBe(1);
    expect(rejected.length).toBe(1);
    expect(await c.prisma.activationRedemption.count({ where: { sub: 'sub_acq_race', orgRef, status: 'REDEEMED' } })).toBe(1);
  });

  it('refuses redeemConfirm after revokeJti for the claim jti', async () => {
    const svc = c.get(PatientAcquisitionService);
    const jti = `jti_rev_${Date.now()}`;
    const token = svc.mintFixture({
      jti,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_rev_int',
      recipientBind: bind('org_hash_rev_int'),
      patientRef: patientRef(),
    });
    await c.prisma.consentRecord.create({
      data: { sub: 'sub_acq_rev', purpose: 'MARKETPLACE_PROCESSING', granted: true, version: 'v-test', source: 'app' },
    });
    await svc.revokeJti(jti);
    await expect(svc.redeemConfirm(token, who('sub_acq_rev'))).rejects.toMatchObject({
      code: 'ACTIVATION_REVOKED',
    });
  });

  const mint = (svc: PatientAcquisitionService, orgRef: string, extra: Record<string, unknown> = {}) =>
    svc.mintFixture({ jti: `jti_${orgRef}_${Math.random().toString(36).slice(2)}`, providerDisplayName: 'Delta Care', vertical: 'CLINIC', marketCode: 'EG', orgRef, recipientBind: bind(orgRef), ...extra });
  const consent = (sub: string) => c.prisma.consentRecord.create({ data: { sub, purpose: 'MARKETPLACE_PROCESSING', granted: true, version: 'v-test', source: 'app' } });

  it('refuses an unbound claim, a different phone and a missing phone', async () => {
    const svc = c.get(PatientAcquisitionService);
    await consent('sub_bind');
    const unbound = mint(svc, 'org_bind', { recipientBind: undefined });
    await expect(svc.redeemConfirm(unbound, who('sub_bind'))).rejects.toMatchObject({ code: 'ACTIVATION_UNBOUND' });
    const t = mint(svc, 'org_bind');
    await expect(svc.redeemPreview(t, { ...who('sub_bind'), phone: '+201111111111' })).rejects.toMatchObject({ code: 'RECIPIENT_MISMATCH' });
    await expect(svc.redeemConfirm(t, { sub: 'sub_bind', roles: [] })).rejects.toMatchObject({ code: 'RECIPIENT_PHONE_REQUIRED' });
    expect(await c.prisma.activationRedemption.count({ where: { sub: 'sub_bind' } })).toBe(0);
  });

  it('delegation: only the guardian of a live dependant may redeem for them, separately from their own link', async () => {
    const svc = c.get(PatientAcquisitionService);
    await consent('sub_guard');
    const kid = await c.prisma.dependant.create({ data: { guardianSub: 'sub_guard', nameEn: 'Synthetic Child', dateOfBirth: new Date('2020-01-01'), relationship: 'CHILD' } });
    const gone = await c.prisma.dependant.create({ data: { guardianSub: 'sub_guard', nameEn: 'Synthetic Adult', dateOfBirth: new Date('2000-01-01'), relationship: 'CHILD', expiresAt: new Date(Date.now() - 1000) } });
    await expect(svc.redeemConfirm(mint(svc, 'org_del'), who('sub_other'), kid.id)).rejects.toMatchObject({ code: 'DEPENDANT_NOT_ALLOWED' });
    await expect(svc.redeemConfirm(mint(svc, 'org_del'), who('sub_guard'), gone.id)).rejects.toMatchObject({ code: 'DEPENDANT_NOT_ALLOWED' });
    const own = await svc.redeemConfirm(mint(svc, 'org_del'), who('sub_guard'));
    const forKid = await svc.redeemConfirm(mint(svc, 'org_del'), who('sub_guard'), kid.id);
    expect(own.identityBinding.dependantId).toBeNull();
    expect(forKid.identityBinding.dependantId).toBe(kid.id);
    await expect(svc.redeemConfirm(mint(svc, 'org_del'), who('sub_guard'), kid.id)).rejects.toMatchObject({ code: 'ALREADY_LINKED' });
  });

  it('the person can withdraw their own link only; the spent claim stays unusable and a new invitation can link again', async () => {
    const svc = c.get(PatientAcquisitionService);
    await consent('sub_wd');
    const token = mint(svc, 'org_wd');
    const first = await svc.redeemConfirm(token, who('sub_wd'));
    await expect(svc.revokeMine(first.redemptionId, 'sub_intruder')).rejects.toMatchObject({ code: 'REDEMPTION_NOT_FOUND' });
    expect((await svc.listMine('sub_intruder')).items).toHaveLength(0);
    await expect(svc.revokeMine(first.redemptionId, 'sub_wd')).resolves.toMatchObject({ status: 'REVOKED' });
    await expect(svc.redeemConfirm(token, who('sub_wd'))).rejects.toMatchObject({ code: 'ACTIVATION_REVOKED' });
    await expect(svc.redeemConfirm(mint(svc, 'org_wd'), who('sub_wd'))).resolves.toMatchObject({ clinicalAccessGranted: false });
  });

  it('provider revoke needs a signature over the jti; the secret itself is not accepted', () => {
    const svc = c.get(PatientAcquisitionService);
    expect(() => svc.assertRevokeSignature('jti_x', secret)).toThrow();
    expect(() => svc.assertRevokeSignature('jti_x', signActivationRevoke(secret, 'jti_y'))).toThrow();
    expect(() => svc.assertRevokeSignature('jti_x', undefined)).toThrow();
    expect(() => svc.assertRevokeSignature('jti_x', signActivationRevoke(secret, 'jti_x'))).not.toThrow();
  });
});
