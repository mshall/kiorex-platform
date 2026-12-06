import { describe, expect, it } from '@jest/globals';
import { patientMarketplaceAcquisition as pma } from '@kiorex/engines';
import { PatientAcquisitionService } from './patient-acquisition.service';

describe('PatientAcquisitionService (ADR-110)', () => {
  const secret = 'unit-test-activation-secret!!';
  const svc = new PatientAcquisitionService();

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

  it('redeem preview returns CREATE_ACCOUNT without creating anything', () => {
    process.env.PATIENT_ACQUISITION_CLAIM_SECRET = secret;
    const token = svc.mintFixture({
      jti: 'jti_unit_2',
      providerDisplayName: 'Delta Care',
      vertical: 'CLINIC',
      marketCode: 'EG',
      orgRef: 'org_hash_x',
    });
    const r = svc.redeemPreview(token, { signedIn: false, alreadyLinked: false, consentGranted: true });
    expect(r.next).toBe('CREATE_ACCOUNT');
    expect(r.attribution).toBe('NEW_KIOREX_USER');
  });
});
