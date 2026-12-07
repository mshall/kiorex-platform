import { Injectable } from '@nestjs/common';
import { patientMarketplaceAcquisition as pma } from '@kiorex/engines';
import { cfg } from '../common/config';
import type { AuthUser } from '../common/auth';
import { ApiError, forbidden, notFound } from '../common/errors';
import { ConsentService } from '../patient/consent/consent.service';

export const PATIENT_ACQUISITION_ACTIVATION_FLAG = 'kiorex.patient_acquisition_activation';

const gone = (code: string, message: string) => new ApiError(410, code, message);

/**
 * ADR-110 Kiorex activation landing / claim redeem (P0).
 *
 * Cryptographic claims are PHI-free (provider display name + opaque jti only).
 * Flag OFF → FlagGuard returns FEATURE_DISABLED before this service runs.
 * This service never creates Kiorex accounts; redeem only returns the next UX step.
 *
 * Final-closure W1 (7 Dec 2026): redeemPreview never trusts client-supplied
 * signedIn / alreadyLinked / consentGranted — signed-in comes from Passport JWT;
 * consent from ConsentRecord; alreadyLinked stays false until an ActivationRedemption ledger exists.
 */
@Injectable()
export class PatientAcquisitionService {
  constructor(private readonly consent: ConsentService) {}

  /**
   * Dedicated activation signing secret only.
   * Never falls back to FIELD_ENCRYPTION_KEY (shared field crypto is a different trust domain).
   * Production refuses missing/short secrets; non-prod requires an explicit env secret (min 16).
   */
  private secret(): string {
    const dedicated = (process.env.PATIENT_ACQUISITION_CLAIM_SECRET ?? '').trim();
    if (cfg().isProd) {
      if (dedicated.length < 32) {
        throw forbidden('ACTIVATION_MISCONFIGURED', 'PATIENT_ACQUISITION_CLAIM_SECRET (min 32) is required in production');
      }
      return dedicated;
    }
    if (dedicated.length >= 16) return dedicated;
    throw forbidden('ACTIVATION_MISCONFIGURED', 'Set PATIENT_ACQUISITION_CLAIM_SECRET (min 16 chars locally, 32 in production)');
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
   * Authenticated redeem preview. Derives signed-in / consent from server state.
   * Does not create or link accounts. Public callers must use GET activate/:token only.
   */
  async redeemPreview(token: string, user: AuthUser | undefined) {
    if (!user?.sub) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue activation');
    const claim = pma.verifyActivationClaim(this.secret(), token);
    // Org-scoped redemption ledger is Wave 2; do not invent ALREADY_LINKED from a phone match.
    const alreadyLinked = false;
    const consentGranted = await this.consent.hasConsent(user.sub, 'MARKETPLACE_PROCESSING');
    const decision = pma.decideActivationRedeem({
      featureEnabled: true,
      claim,
      signedIn: true,
      alreadyLinkedToKiorex: alreadyLinked,
      consentGrantedForMarketplace: consentGranted,
    });
    if (!decision.ok) {
      if (decision.code === 'EXPIRED') throw gone('ACTIVATION_EXPIRED', 'This activation link has expired');
      if (decision.code === 'INVALID') throw notFound('ACTIVATION_INVALID', 'This activation link is not valid');
      throw forbidden(decision.code, 'Activation cannot continue');
    }
    return {
      next: decision.next,
      attribution: decision.attribution,
      jti: decision.jti,
      derived: { signedIn: true, alreadyLinked, consentGranted },
    };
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
