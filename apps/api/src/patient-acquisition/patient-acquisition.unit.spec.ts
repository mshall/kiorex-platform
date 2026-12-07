import { describe, expect, it } from '@jest/globals';
import { patientMarketplaceAcquisition as pma } from '@kiorex/engines';
import { PatientAcquisitionService } from './patient-acquisition.service';

describe('PatientAcquisitionService (ADR-110)', () => {
  const secret = 'unit-test-activation-secret!!';
  const consent = {
    hasConsent: async (_sub: string, _purpose: string) => true,
  };
  const svc = new PatientAcquisitionService(consent as never);

  it('views a valid mint and refuses garbage', () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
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

  it('redeem preview requires auth and ignores any client trust model', async () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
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
    const noConsent = new PatientAcquisitionService({ hasConsent: async () => false } as never);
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
    // Do not plant shared field-crypto material in the test tree (gitleaks). Ambient FIELD_ENCRYPTION_KEY must not unlock claims.
    expect(() => svc.view('anything')).toThrow(/ACTIVATION_MISCONFIGURED|CLAIM_SECRET/i);
  });
});

