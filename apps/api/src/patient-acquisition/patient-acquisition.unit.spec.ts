import { describe, expect, it } from '@jest/globals';
import { patientMarketplaceAcquisition as pma } from '@kiorex/engines';
import { PatientAcquisitionService } from './patient-acquisition.service';

function makePrisma(seed: { redemptions?: Array<{ jti: string; sub: string; orgRef: string; status: string }> } = {}) {
  const redemptions = [...(seed.redemptions ?? [])];
  return {
    activationRedemption: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        const status = where.status as string | undefined;
        const or = where.OR as Array<Record<string, string>> | undefined;
        const hit = redemptions.find((r) => {
          if (status && r.status !== status) return false;
          if (!or) return false;
          return or.some((clause) => {
            if (clause.jti) return r.jti === clause.jti;
            return r.sub === clause.sub && r.orgRef === clause.orgRef;
          });
        });
        return hit ? { id: 'row_' + hit.jti } : null;
      },
      create: async ({ data }: { data: { jti: string; sub: string; orgRef: string; status: string } }) => {
        if (redemptions.some((r) => r.jti === data.jti && r.status === 'REDEEMED')) {
          const err = Object.assign(new Error('Unique constraint'), { code: 'P2002' });
          throw err;
        }
        redemptions.push({ jti: data.jti, sub: data.sub, orgRef: data.orgRef, status: data.status });
        return { id: 'row_' + data.jti, ...data, redeemedAt: new Date() };
      },
    },
  };
}

describe('PatientAcquisitionService (ADR-110)', () => {
  const secret = 'unit-test-activation-secret!!';
  const consent = {
    hasConsent: async (_sub: string, _purpose: string) => true,
  };

  it('views a valid mint and refuses garbage', () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    const svc = new PatientAcquisitionService(consent as never, makePrisma() as never);
    const token = pma.mintActivationClaim(secret, {
      jti: 'jti_unit_1',
      exp: Math.floor(Date.now() / 1000) + 600,
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_x',
      locale: 'en',
    });
    const view = svc.view(token);
    expect(view.status).toBe('READY');
    expect(view.providerDisplayName).toBe('Delta Care');
    expect(() => svc.view('kxpa1.bad.sig')).toThrow();
  });

  it('redeem preview requires auth and derives alreadyLinked=false from empty ledger', async () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    const svc = new PatientAcquisitionService(consent as never, makePrisma() as never);
    const token = svc.mintFixture({
      jti: 'jti_unit_2',
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_x',
    });
    await expect(svc.redeemPreview(token, undefined)).rejects.toMatchObject({ code: 'AUTH_REQUIRED' });
    const r = await svc.redeemPreview(token, { sub: 'user_1', roles: [] });
    expect(r.next).toBe('LINK_EXISTING');
    expect(r.attribution).toBe('EXISTING_ACCOUNT_LINKED');
    expect(r.derived).toEqual({ signedIn: true, alreadyLinked: false, consentGranted: true });
  });

  it('redeem preview refuses when MARKETPLACE_PROCESSING consent is absent on the server', async () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    const noConsent = new PatientAcquisitionService({ hasConsent: async () => false } as never, makePrisma() as never);
    const token = noConsent.mintFixture({
      jti: 'jti_unit_3',
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_x',
    });
    await expect(noConsent.redeemPreview(token, { sub: 'user_2', roles: [] })).rejects.toMatchObject({
      code: 'CONSENT_REQUIRED',
    });
  });

  it('never falls back to FIELD_ENCRYPTION_KEY for claim signing', () => {
    delete process.env.PATIENT_ACQUISITION_CLAIM_SECRET;
    const svc = new PatientAcquisitionService(consent as never, makePrisma() as never);
    expect(() => svc.view('anything')).toThrow(/ACTIVATION_MISCONFIGURED|CLAIM_SECRET/i);
  });

  it('redeemConfirm writes ledger and subsequent preview reports alreadyLinked', async () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    const prisma = makePrisma();
    const svc = new PatientAcquisitionService(consent as never, prisma as never);
    const token = svc.mintFixture({
      jti: 'jti_unit_4',
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_y',
    });
    const confirmed = await svc.redeemConfirm(token, { sub: 'user_3', roles: [] });
    expect(confirmed.redemptionId).toMatch(/^row_/);
    expect(confirmed.derived.alreadyLinked).toBe(true);
    await expect(svc.redeemPreview(token, { sub: 'user_3', roles: [] })).rejects.toMatchObject({ code: 'ALREADY_LINKED' });
    await expect(svc.redeemConfirm(token, { sub: 'user_3', roles: [] })).rejects.toMatchObject({ code: 'ALREADY_LINKED' });
  });

  it('treats prior subject+org redemption as alreadyLinked even with a new jti', async () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    const prisma = makePrisma({
      redemptions: [{ jti: 'old_jti', sub: 'user_4', orgRef: 'org_hash_z', status: 'REDEEMED' }],
    });
    const svc = new PatientAcquisitionService(consent as never, prisma as never);
    const token = svc.mintFixture({
      jti: 'new_jti',
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_z',
    });
    await expect(svc.redeemPreview(token, { sub: 'user_4', roles: [] })).rejects.toMatchObject({ code: 'ALREADY_LINKED' });
    expect(await svc.isAlreadyLinked('user_4', 'new_jti', 'org_hash_z')).toBe(true);
  });
});
