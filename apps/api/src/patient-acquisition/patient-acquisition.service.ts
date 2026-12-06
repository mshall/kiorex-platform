import { Injectable } from '@nestjs/common';
import { patientMarketplaceAcquisition as pma } from '@kiorex/engines';
import { cfg } from '../common/config';
import { ApiError, forbidden, notFound } from '../common/errors';

export const PATIENT_ACQUISITION_ACTIVATION_FLAG = 'kiorex.patient_acquisition_activation';

const gone = (code: string, message: string) => new ApiError(410, code, message);

/**
 * ADR-110 Kiorex activation landing / claim redeem (P0).
 *
 * Cryptographic claims are PHI-free (provider display name + opaque jti only).
 * Flag OFF → FlagGuard returns FEATURE_DISABLED before this service runs.
 * This service never creates Kiorex accounts; redeem only returns the next UX step.
 */
@Injectable()
export class PatientAcquisitionService {
  private secret(): string {
    const s = process.env.PATIENT_ACQUISITION_CLAIM_SECRET || cfg().fieldKey;
    if (!s || s.length < 16) throw forbidden('ACTIVATION_MISCONFIGURED', 'Activation is not configured');
    return s;
  }

  view(token: string) {
    const verified = pma.verifyActivationClaim(this.secret(), token);
    const landing = pma.activationLandingView(verified, true);
    if (landing.status === 'INVALID') throw notFound('ACTIVATION_INVALID', 'This activation link is not valid');
    if (landing.status === 'EXPIRED') throw gone('ACTIVATION_EXPIRED', 'This activation link has expired');
    return {
      status: landing.status,
      providerDisplayName: landing.providerDisplayName,
      vertical: landing.vertical,
      marketCode: landing.marketCode,
      branchLabel: landing.branchLabel ?? null,
      locale: landing.locale ?? null,
    };
  }

  /**
   * Preview redeem path only. Does not create or link accounts.
   * Consent must already be recorded by the patient web consent flow when flag is ON.
   */
  redeemPreview(token: string, input: { signedIn: boolean; alreadyLinked: boolean; consentGranted: boolean }) {
    const claim = pma.verifyActivationClaim(this.secret(), token);
    const decision = pma.decideActivationRedeem({
      featureEnabled: true,
      claim,
      signedIn: input.signedIn,
      alreadyLinkedToKiorex: input.alreadyLinked,
      consentGrantedForMarketplace: input.consentGranted,
    });
    if (!decision.ok) {
      if (decision.code === 'EXPIRED') throw gone('ACTIVATION_EXPIRED', 'This activation link has expired');
      if (decision.code === 'INVALID') throw notFound('ACTIVATION_INVALID', 'This activation link is not valid');
      throw forbidden(decision.code, 'Activation cannot continue');
    }
    return { next: decision.next, attribution: decision.attribution, jti: decision.jti };
  }

  /** Dev/fixture mint only — never exposed on production routes. */
  mintFixture(input: {
    jti: string;
    providerDisplayName: string;
    vertical: pma.VerticalKind;
    marketCode: string;
    orgRef: string;
    ttlSeconds?: number;
    locale?: 'ar' | 'en';
    branchLabel?: string;
  }): string {
    const exp = Math.floor(Date.now() / 1000) + (input.ttlSeconds ?? 86_400);
    return pma.mintActivationClaim(this.secret(), { ...input, exp });
  }
}
