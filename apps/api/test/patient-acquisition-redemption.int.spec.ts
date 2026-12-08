import { createHash } from 'node:crypto';
import { PatientAcquisitionService } from '../src/patient-acquisition/patient-acquisition.service';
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
      patientRef: pref,
    });
    const tokenB = svc.mintFixture({
      jti: `jti_b_${Date.now()}`,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_int_1',
      patientRef: pref,
    });

    await c.prisma.consentRecord.create({
      data: { sub: 'sub_acq_int', purpose: 'MARKETPLACE_PROCESSING', granted: true, version: 'v-test', source: 'app' },
    });

    const a = await svc.redeemConfirm(tokenA, { sub: 'sub_acq_int', roles: [] });
    expect(a.clinicalAccessGranted).toBe(false);
    expect(a.patientRef).toBe(pref);

    await expect(svc.redeemConfirm(tokenB, { sub: 'sub_acq_int', roles: [] })).rejects.toMatchObject({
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
      patientRef: pref,
    });
    const t2 = svc.mintFixture({
      jti: `jti_race_2_${Date.now()}`,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef,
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
      withTimeout(svc.redeemConfirm(t1, { sub: 'sub_acq_race', roles: [] }), 15_000),
      withTimeout(svc.redeemConfirm(t2, { sub: 'sub_acq_race', roles: [] }), 15_000),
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
      patientRef: patientRef(),
    });
    await c.prisma.consentRecord.create({
      data: { sub: 'sub_acq_rev', purpose: 'MARKETPLACE_PROCESSING', granted: true, version: 'v-test', source: 'app' },
    });
    await svc.revokeJti(jti);
    await expect(svc.redeemConfirm(token, { sub: 'sub_acq_rev', roles: [] })).rejects.toMatchObject({
      code: 'ACTIVATION_REVOKED',
    });
  });
});
