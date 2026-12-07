import { Injectable } from '@nestjs/common';
import { patientMarketplaceAcquisition as pma } from '@kiorex/engines';
import { cfg } from '../common/config';
import type { AuthUser } from '../common/auth';
import { ApiError, conflict, forbidden, notFound } from '../common/errors';
import { ConsentService } from '../patient/patient-public';
import { PrismaService } from '../prisma/prisma.service';

export const PATIENT_ACQUISITION_ACTIVATION_FLAG = 'kiorex.patient_acquisition_activation';

const gone = (code: string, message: string) => new ApiError(410, code, message);

/**
 * ADR-110 Kiorex activation landing / claim redeem (P0 + Final Closure W2 ledger).
 *
 * Cryptographic claims are PHI-free (provider display name + opaque jti only).
 * Flag OFF → FlagGuard returns FEATURE_DISABLED before this service runs.
 * redeemPreview never creates accounts; redeemConfirm records a durable ActivationRedemption
 * (verified link / redeem intent) with jti uniqueness as concurrency control.
 */
@Injectable()
export class PatientAcquisitionService {
  constructor(
    private readonly consent: ConsentService,
    private readonly prisma: PrismaService,
  ) {}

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

  /** True when this jti was redeemed, or this subject already redeemed any claim for the same orgRef. */
  async isAlreadyLinked(sub: string, jti: string, orgRef: string): Promise<boolean> {
    const hit = await this.prisma.activationRedemption.findFirst({
      where: {
        status: 'REDEEMED',
        OR: [{ jti }, { sub, orgRef }],
      },
      select: { id: true },
    });
    return !!hit;
  }

  private async decide(token: string, user: AuthUser) {
    const claim = pma.verifyActivationClaim(this.secret(), token);
    if (!claim.ok) {
      return {
        claim,
        decision: null as ReturnType<typeof pma.decideActivationRedeem> | null,
        alreadyLinked: false,
        consentGranted: false,
      };
    }
    const alreadyLinked = await this.isAlreadyLinked(user.sub, claim.payload.jti, claim.payload.orgRef);
    const consentGranted = await this.consent.hasConsent(user.sub, 'MARKETPLACE_PROCESSING');
    const decision = pma.decideActivationRedeem({
      featureEnabled: true,
      claim,
      signedIn: true,
      alreadyLinkedToKiorex: alreadyLinked,
      consentGrantedForMarketplace: consentGranted,
    });
    return { claim, decision, alreadyLinked, consentGranted };
  }

  private mapDecisionError(decision: Extract<ReturnType<typeof pma.decideActivationRedeem>, { ok: false }>): never {
    if (decision.code === 'EXPIRED') throw gone('ACTIVATION_EXPIRED', 'This activation link has expired');
    if (decision.code === 'INVALID') throw notFound('ACTIVATION_INVALID', 'This activation link is not valid');
    if (decision.code === 'ALREADY_LINKED') throw conflict('ALREADY_LINKED', 'This activation was already redeemed');
    throw forbidden(decision.code, 'Activation cannot continue');
  }

  /**
   * Authenticated redeem preview. Derives signed-in / consent / alreadyLinked from server state.
   * Does not create accounts or write the ledger. Public callers must use GET activate/:token only.
   */
  async redeemPreview(token: string, user: AuthUser | undefined) {
    if (!user?.sub) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue activation');
    const { decision, alreadyLinked, consentGranted } = await this.decide(token, user);
    if (!decision || !decision.ok) this.mapDecisionError(decision ?? { ok: false, code: 'INVALID' });
    return {
      next: decision.next,
      attribution: decision.attribution,
      jti: decision.jti,
      derived: { signedIn: true, alreadyLinked, consentGranted },
    };
  }

  /**
   * Authenticated redeem confirm: CAS-insert ActivationRedemption by jti (unique).
   * Records verified link / redeem intent for the Passport subject. Does not create Passport accounts.
   * Concurrent double-redeem → ALREADY_LINKED (unique jti / subject+org).
   */
  async redeemConfirm(token: string, user: AuthUser | undefined) {
    if (!user?.sub) throw new ApiError(401, 'AUTH_REQUIRED', 'Sign in to continue activation');
    const { claim, decision, alreadyLinked, consentGranted } = await this.decide(token, user);
    if (!claim.ok) this.mapDecisionError({ ok: false, code: claim.reason === 'EXPIRED' ? 'EXPIRED' : 'INVALID' });
    if (!decision || !decision.ok) this.mapDecisionError(decision ?? { ok: false, code: 'INVALID' });
    if (alreadyLinked) throw conflict('ALREADY_LINKED', 'This activation was already redeemed');

    const payload = claim.payload;
    try {
      const row = await this.prisma.activationRedemption.create({
        data: {
          jti: payload.jti,
          sub: user.sub,
          orgRef: payload.orgRef,
          vertical: payload.vertical,
          marketCode: payload.marketCode,
          next: decision.next,
          attribution: decision.attribution,
          status: 'REDEEMED',
        },
      });
      return {
        redemptionId: row.id,
        next: decision.next,
        attribution: decision.attribution,
        jti: decision.jti,
        derived: { signedIn: true, alreadyLinked: true, consentGranted },
      };
    } catch (e) {
      const code = (e as { code?: string })?.code;
      if (code === 'P2002') throw conflict('ALREADY_LINKED', 'This activation was already redeemed');
      throw e;
    }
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
